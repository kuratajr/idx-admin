import { getServerTunnelStatus, syncServerTunnel } from "@/api/tunnel"
import { Button, ButtonProps } from "@/components/ui/button"
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { IconButton } from "@/components/xui/icon-button"
import type { TunnelDesiredState } from "@/types"
import useSetting from "@/hooks/useSetting"
import { LinkIcon } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

function snapshotToString(v: unknown): string {
    if (v == null) return ""
    if (typeof v === "string") return v
    try {
        return JSON.stringify(v, null, 2)
    } catch {
        return String(v)
    }
}

type TunnelRow = {
    key: string
    protocol: "tcp" | "udp" | "both"
    localPort: string
    serverPort: string
    enabled: boolean
}

function isValidPort(v: number) {
    return Number.isFinite(v) && v > 0 && v <= 65535
}

function deriveHostOnly(v: string): string {
    const s = (v || "").trim()
    if (!s) return ""
    // Best-effort: keep IPv6 bracket form or strip :port for ipv4/hostname.
    if (s.startsWith("[") && s.includes("]")) {
        return s.slice(0, s.indexOf("]") + 1)
    }
    const idx = s.lastIndexOf(":")
    if (idx > 0 && s.indexOf(":") === idx) {
        // single colon => likely host:port
        return s.slice(0, idx)
    }
    return s
}

type TunnelReportItem = {
    id?: string
    protocol?: string
    state?: string
    local_addr?: string
    requested_port?: number
    assigned_remote_port?: number
    public_addr?: string
    // other fields ignored
}

function parseLocalPort(localAddr?: string): number | null {
    const s = (localAddr || "").trim()
    if (!s) return null
    // expected: host:port (host might include ':' in ipv6 but snapshot seems ipv4)
    const idx = s.lastIndexOf(":")
    if (idx < 0) return null
    const p = parseInt(s.slice(idx + 1), 10)
    return Number.isFinite(p) && p > 0 && p <= 65535 ? p : null
}

function extractTunnelSnapshot(statusJson: string): { tunnels: TunnelReportItem[] } | null {
    const raw = (statusJson || "").trim()
    if (!raw) return null
    try {
        const outer = JSON.parse(raw)
        // server may return { snapshot: "<json string>" } or direct snapshot object
        const snap = typeof outer?.snapshot === "string" ? JSON.parse(outer.snapshot) : outer?.snapshot ?? outer
        const tunnels = Array.isArray(snap?.tunnels) ? (snap.tunnels as TunnelReportItem[]) : []
        return { tunnels }
    } catch {
        return null
    }
}

interface ServerTunnelCardProps extends ButtonProps {
    sid: number
    menuItem?: boolean
    hintOffline?: boolean
}

export const ServerTunnelCard = ({
    sid,
    menuItem = false,
    hintOffline = false,
    ...props
}: ServerTunnelCardProps) => {
    const { t } = useTranslation()
    const { data: settingResp } = useSetting()
    const [open, setOpen] = useState(false)
    const [loadingStatus, setLoadingStatus] = useState(false)
    const [syncing, setSyncing] = useState(false)

    const [statusJson, setStatusJson] = useState<string>("")
    const [replaceAll, setReplaceAll] = useState(true)
    const [insecureSkipVerify, setInsecureSkipVerify] = useState(true)
    const [useXtpro, setUseXtpro] = useState(false)
    const [xtproAddr, setXtproAddr] = useState("")
    const [rows, setRows] = useState<TunnelRow[]>([])

    const offlineHintText = useMemo(() => {
        if (!hintOffline) return ""
        return "Hint: server looks offline (last_active). Backend will still validate TaskStream online."
    }, [hintOffline])

    const derivedDefaultServerAddr = useMemo(() => {
        const installHost = (settingResp?.config as any)?.install_host as string | undefined
        const hostOnly = deriveHostOnly(
            (installHost && installHost.trim().length > 0 ? installHost.trim() : "") ||
                window.location.host,
        )
        return `${hostOnly}:8882`
    }, [settingResp])

    const refreshStatus = async () => {
        setLoadingStatus(true)
        try {
            const snap = await getServerTunnelStatus(sid)
            const s = snapshotToString(snap)
            setStatusJson(s)
            const parsed = extractTunnelSnapshot(s)
            if (!parsed) {
                setRows([])
                return
            }
            const nextRows: TunnelRow[] = (parsed.tunnels || []).map((t, idx) => {
                const proto = (t.protocol || "tcp").toLowerCase()
                const lp = parseLocalPort(t.local_addr)
                const rp = typeof t.requested_port === "number" ? t.requested_port : 0
                return {
                    key: `${t.id || idx}-${Date.now()}-${idx}`,
                    protocol:
                            proto === "udp" || proto === "both" || proto === "http" || proto === "https"
                                ? (proto as any)
                                : "tcp",
                    localPort: lp ? String(lp) : "",
                    serverPort: rp ? String(rp) : "",
                    enabled: (t.state || "").toLowerCase() === "active",
                }
            })
            setRows(nextRows)
        } catch (e) {
            console.error(e)
            toast(t("Error"), { description: (e as Error).message || t("Results.UnExpectedError") })
        } finally {
            setLoadingStatus(false)
        }
    }

    useEffect(() => {
        if (!open) return
        setXtproAddr((prev) => (prev.trim().length ? prev : derivedDefaultServerAddr))
        // if no snapshot -> keep empty list; snapshot will populate rows in refreshStatus
        void refreshStatus()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open])

    const applySync = async () => {
        const desiredTunnels: TunnelDesiredState["tunnels"] = []
        for (let i = 0; i < rows.length; i++) {
            const r = rows[i]
            if (!r.enabled) continue
            const lp = parseInt(r.localPort, 10)
            const sp = parseInt(r.serverPort, 10)
            if (!isValidPort(lp)) {
                toast(t("Error"), { description: `Row ${i + 1}: invalid local port` })
                return
            }
            if (!isValidPort(sp)) {
                toast(t("Error"), { description: `Row ${i + 1}: invalid server port` })
                return
            }
            const addr = useXtpro ? xtproAddr.trim() : derivedDefaultServerAddr
            if (!addr) {
                toast(t("Error"), { description: "Tunnel server addr is empty" })
                return
            }
            desiredTunnels.push({
                id: `${r.protocol}-${lp}-${sp}`,
                server_addr: addr,
                protocol: r.protocol,
                local_host: "0.0.0.0",
                local_port: lp,
                requested_port: sp,
                enabled: true,
                insecure_skip_verify: insecureSkipVerify,
            })
        }

        if (!desiredTunnels.length) {
            if (replaceAll) {
                // Allow "clear all tunnels" by sending an empty list with replace=true.
            } else {
                toast(t("Error"), { description: "No enabled tunnels" })
                return
            }
        }

        const desired: TunnelDesiredState = {
            replace: replaceAll,
            tunnels: desiredTunnels,
        }

        setSyncing(true)
        try {
            const snap = await syncServerTunnel(sid, desired)
            setStatusJson(snapshotToString(snap))
            toast(t("Done"), { description: "Tunnel sync completed" })
            await refreshStatus()
        } catch (e) {
            console.error(e)
            toast(t("Error"), { description: (e as Error).message || t("Results.UnExpectedError") })
        } finally {
            setSyncing(false)
        }
    }

    const opened = useMemo(() => {
        const parsed = extractTunnelSnapshot(statusJson)
        const tunnels = parsed?.tunnels || []
        return tunnels.filter((t) => (t.state || "").toLowerCase() === "active")
    }, [statusJson])

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                {menuItem ? (
                    <button
                        type="button"
                        className="flex w-full items-center text-sm px-2 py-2 hover:bg-accent hover:text-accent-foreground"
                        onClick={() => setOpen(true)}
                    >
                        <LinkIcon className="h-4 w-4 mr-2" />
                        <span>Tunnel</span>
                    </button>
                ) : (
                    <IconButton {...props} icon="expand" />
                )}
            </DialogTrigger>
            <DialogContent className="sm:max-w-3xl">
                <ScrollArea className="max-h-[calc(100dvh-5rem)] p-3">
                    <div className="items-center mx-1 space-y-3">
                        <DialogHeader>
                            <DialogTitle>Tunnel</DialogTitle>
                            <DialogDescription>
                                Server #{sid}. {offlineHintText}
                            </DialogDescription>
                        </DialogHeader>

                        <div className="grid gap-3 md:grid-cols-2">
                            <div className="space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="text-sm font-medium">Set tunnel</div>
                                    <div className="flex items-center gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            className="h-8 px-2 text-xs"
                                            onClick={() => {
                                                setReplaceAll(true)
                                                setInsecureSkipVerify(true)
                                                setUseXtpro(false)
                                                setXtproAddr(derivedDefaultServerAddr)
                                                setRows([])
                                            }}
                                        >
                                            Reset
                                        </Button>
                                        <Button
                                            type="button"
                                            variant="default"
                                            className="h-8 px-2 text-xs"
                                            onClick={applySync}
                                            disabled={syncing}
                                        >
                                            {syncing ? `${t("Loading")}...` : t("Submit")}
                                        </Button>
                                    </div>
                                </div>
                                <div className="space-y-2 rounded-md border p-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="text-xs font-medium opacity-80">Tunnel server</div>
                                        <label className="flex items-center gap-2 text-xs">
                                            <input
                                                type="checkbox"
                                                checked={useXtpro}
                                                onChange={(e) => setUseXtpro(e.target.checked)}
                                            />
                                            Use XTPro server
                                        </label>
                                    </div>
                                    {!useXtpro ? (
                                        <div className="text-xs text-muted-foreground">
                                            Default: <span className="font-mono">{derivedDefaultServerAddr}</span>
                                        </div>
                                    ) : (
                                        <>
                                            <Input
                                                value={xtproAddr}
                                                onChange={(e) => setXtproAddr(e.target.value)}
                                                placeholder='XTPro ip:port (e.g. "1.2.3.4:8882")'
                                                className="font-mono text-xs"
                                            />
                                            <div className="text-xs text-muted-foreground">
                                                If empty, fallback:{" "}
                                                <span className="font-mono">{derivedDefaultServerAddr}</span>
                                            </div>
                                        </>
                                    )}
                                </div>

                                <div className="space-y-2 rounded-md border p-3">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="text-xs font-medium opacity-80">
                                            Ports (protocol: local → server)
                                        </div>
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            className="h-8 px-2 text-xs"
                                            onClick={() =>
                                                setRows((prev) => [
                                                    ...prev,
                                                    {
                                                        key: `r${Date.now()}`,
                                                        protocol: "tcp",
                                                        localPort: "",
                                                        serverPort: "",
                                                        enabled: true,
                                                    },
                                                ])
                                            }
                                        >
                                            + Add
                                        </Button>
                                    </div>
                                    <div className="space-y-2">
                                        {rows.map((r) => (
                                            <div
                                                key={r.key}
                                                className="flex items-center gap-2 rounded-md border p-2"
                                            >
                                                <label className="flex items-center gap-2 text-xs">
                                                    <input
                                                        type="checkbox"
                                                        checked={r.enabled}
                                                        onChange={(e) => {
                                                            const v = e.target.checked
                                                            setRows((prev) =>
                                                                prev.map((x) =>
                                                                    x.key === r.key ? { ...x, enabled: v } : x,
                                                                ),
                                                            )
                                                        }}
                                                    />
                                                </label>
                                                <select
                                                    value={r.protocol}
                                                    onChange={(e) => {
                                                        const v = e.target.value as any
                                                        setRows((prev) =>
                                                            prev.map((x) =>
                                                                x.key === r.key ? { ...x, protocol: v } : x,
                                                            ),
                                                        )
                                                    }}
                                                    className="h-8 rounded-md border bg-background px-2 text-xs"
                                                >
                                                    <option value="tcp">tcp</option>
                                                    <option value="udp">udp</option>
                                                    <option value="both">both (tcp+udp)</option>
                                                    <option value="http">http</option>
                                                    <option value="https">https</option>
                                                </select>
                                                <Input
                                                    value={r.localPort}
                                                    onChange={(e) => {
                                                        const v = e.target.value
                                                        setRows((prev) =>
                                                            prev.map((x) =>
                                                                x.key === r.key ? { ...x, localPort: v } : x,
                                                            ),
                                                        )
                                                    }}
                                                    placeholder="local port"
                                                    className="h-8 text-xs font-mono"
                                                />
                                                <div className="text-xs opacity-60">→</div>
                                                <Input
                                                    value={r.serverPort}
                                                    onChange={(e) => {
                                                        const v = e.target.value
                                                        setRows((prev) =>
                                                            prev.map((x) =>
                                                                x.key === r.key ? { ...x, serverPort: v } : x,
                                                            ),
                                                        )
                                                    }}
                                                    placeholder="server port"
                                                    className="h-8 text-xs font-mono"
                                                />
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    className="h-8 px-2 text-xs"
                                                    onClick={() => setRows((prev) => prev.filter((x) => x.key !== r.key))}
                                                >
                                                    Remove
                                                </Button>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="space-y-2 rounded-md border p-3">
                                    <div className="text-xs font-medium opacity-80">Advanced</div>
                                    <div className="grid gap-2 sm:grid-cols-2">
                                        <label className="flex items-center gap-2 text-xs">
                                            <input
                                                type="checkbox"
                                                checked={replaceAll}
                                                onChange={(e) => setReplaceAll(e.target.checked)}
                                            />
                                            replace (replace all tunnels)
                                        </label>
                                        <label className="flex items-center gap-2 text-xs">
                                            <input
                                                type="checkbox"
                                                checked={insecureSkipVerify}
                                                onChange={(e) => setInsecureSkipVerify(e.target.checked)}
                                            />
                                            insecure_skip_verify
                                        </label>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="text-sm font-medium">Preview & Status</div>
                                    <div className="flex items-center gap-2">
                                        <Button
                                            type="button"
                                            variant="secondary"
                                            className="h-8 px-2 text-xs"
                                            onClick={refreshStatus}
                                            disabled={loadingStatus}
                                        >
                                            {loadingStatus ? `${t("Loading")}...` : t("Refresh")}
                                        </Button>
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <div className="text-xs font-medium opacity-80">Opened ports</div>
                                    <div className="rounded-md border p-3 text-xs space-y-2">
                                        {opened.length ? (
                                            opened.map((x, i) => (
                                                <div key={`${x.id || i}`} className="flex flex-col gap-1">
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-mono">
                                                            {(x.protocol || "tcp").toUpperCase()}
                                                        </span>
                                                        <span className="opacity-70">local</span>
                                                        <span className="font-mono">
                                                            {x.local_addr || "-"}
                                                        </span>
                                                        <span className="opacity-70">requested</span>
                                                        <span className="font-mono">
                                                            {typeof x.requested_port === "number"
                                                                ? x.requested_port
                                                                : "-"}
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <span className="opacity-70">public</span>
                                                        <span className="font-mono">
                                                            {x.public_addr || "-"}
                                                        </span>
                                                        <span className="opacity-70">assigned</span>
                                                        <span className="font-mono">
                                                            {typeof x.assigned_remote_port === "number"
                                                                ? x.assigned_remote_port
                                                                : "-"}
                                                        </span>
                                                    </div>
                                                </div>
                                            ))
                                        ) : (
                                            <div className="text-muted-foreground">
                                                {loadingStatus ? `${t("Loading")}...` : "No opened ports"}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        <DialogFooter className="justify-end">
                            <DialogClose asChild>
                                <Button type="button" variant="secondary">
                                    {t("Close")}
                                </Button>
                            </DialogClose>
                        </DialogFooter>
                    </div>
                </ScrollArea>
            </DialogContent>
        </Dialog>
    )
}

