import { generateServerGcpAccessToken } from "@/api/server"
import { Button } from "@/components/ui/button"
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { copyToClipboard } from "@/lib/utils"
import type { ModelServer } from "@/types"
import { KeyRound } from "lucide-react"
import { KeyedMutator } from "swr"
import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

type ServerGcpTokenMenuItemProps = {
    server: ModelServer
    mutate: KeyedMutator<ModelServer[]>
}

type CachedGcpToken = {
    token: string
    expire_time?: string
    workstation?: string
    cached_at: number
}

const cacheKey = (serverId: number) => `idx:gcp_token:${serverId}`
const TWO_HOURS_MS = 2 * 60 * 60 * 1000

function readCache(serverId: number): CachedGcpToken | null {
    try {
        const raw = localStorage.getItem(cacheKey(serverId))
        if (!raw) return null
        const obj = JSON.parse(raw) as CachedGcpToken
        if (!obj || typeof obj.token !== "string") return null
        return obj
    } catch {
        return null
    }
}

function writeCache(serverId: number, v: CachedGcpToken) {
    try {
        localStorage.setItem(cacheKey(serverId), JSON.stringify(v))
    } catch {
        // ignore
    }
}

function parseExpireMs(expire?: string): number | null {
    if (!expire) return null
    const t = new Date(expire).getTime()
    return Number.isNaN(t) ? null : t
}

function base64UrlToString(input: string): string {
    const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4))
    const b64 = (input + pad).replace(/-/g, "+").replace(/_/g, "/")
    // atob handles base64 -> binary string; keep it as utf-8 best-effort
    const bin = atob(b64)
    try {
        const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
        return new TextDecoder().decode(bytes)
    } catch {
        return bin
    }
}

function tryDecodeJwt(token: string): { header?: any; payload?: any; error?: string } | null {
    const t = (token || "").trim()
    const parts = t.split(".")
    if (parts.length !== 3) return null
    try {
        const headerStr = base64UrlToString(parts[0])
        const payloadStr = base64UrlToString(parts[1])
        return {
            header: JSON.parse(headerStr),
            payload: JSON.parse(payloadStr),
        }
    } catch (e: any) {
        return { error: e?.message || "Failed to decode JWT" }
    }
}

function fmtUnixSeconds(sec?: any): string {
    const n = typeof sec === "string" ? parseInt(sec, 10) : typeof sec === "number" ? sec : NaN
    if (!Number.isFinite(n) || n <= 0) return "-"
    const d = new Date(n * 1000)
    return Number.isNaN(d.getTime()) ? "-" : d.toLocaleString()
}

export function ServerGcpTokenMenuItem({ server, mutate }: ServerGcpTokenMenuItemProps) {
    const { t } = useTranslation()
    const [open, setOpen] = useState(false)
    const [workstation, setWorkstation] = useState(server.workstation_gcp ?? "")
    const [ttl, setTtl] = useState("86400s")
    const [token, setToken] = useState(server.token_gcp ?? "")
    const [expire, setExpire] = useState("")
    const [loading, setLoading] = useState(false)
    const [needsInput, setNeedsInput] = useState(false)
    const [credId, setCredId] = useState<number>(0)

    const jwtInfo = useMemo(() => {
        const out = tryDecodeJwt(token)
        if (!out) return null
        if (out.error) return { error: out.error } as const
        const p = out.payload ?? {}
        return {
            aud: (p as any)?.aud,
            exp: (p as any)?.exp,
        } as const
    }, [token])

    const audHost = useMemo(() => {
        if (!jwtInfo || ("error" in jwtInfo && (jwtInfo as any).error)) return ""
        const aud = (jwtInfo as any).aud
        if (typeof aud === "string") return aud
        if (Array.isArray(aud)) {
            const first = aud.find((x) => typeof x === "string")
            return first || ""
        }
        return ""
    }, [jwtInfo])

    const handleOpen = (v: boolean) => {
        setOpen(v)
        if (v) {
            const cached = readCache(server.id)
            const serverTok = server.token_gcp ?? ""
            const tokenToUse = serverTok || cached?.token || ""
            // Only trust cached expire when it matches the current server token (avoid stale).
            const expireToUse =
                cached && cached.token && cached.token === tokenToUse ? cached.expire_time || "" : ""

            setWorkstation(server.workstation_gcp ?? cached?.workstation ?? "")
            setTtl("86400s")
            setToken(tokenToUse)
            setExpire(expireToUse)
            setNeedsInput(false)
            setCredId(0)
        }
    }

    const fetchToken = async (opts?: { workstation?: string; ttl?: string; oauth2_gg_id?: number }) => {
        setLoading(true)
        try {
            const resp = await generateServerGcpAccessToken(server.id, opts)
            setToken(resp.access_token || "")
            setExpire(resp.expire_time || "")
            // backend also echoes workstation used; keep local field in sync
            if (resp.workstation) setWorkstation(resp.workstation)
            if (resp.access_token) {
                writeCache(server.id, {
                    token: resp.access_token,
                    expire_time: resp.expire_time || undefined,
                    workstation: resp.workstation || opts?.workstation,
                    cached_at: Date.now(),
                })
            }
            toast(t("Success"))
            await mutate()
            setNeedsInput(false)
            setOpen(true)
        } catch (e: any) {
            console.error(e)
            const msg = e?.message || t("Results.UnExpectedError")
            // If server doesn't have workstation_gcp and user didn't provide body, prompt for input.
            if (String(msg).toLowerCase().includes("workstation is required")) {
                setNeedsInput(true)
                setOpen(true)
            }
            toast(t("Error"), { description: msg })
        } finally {
            setLoading(false)
        }
    }

    const onClickMenu = async () => {
        // Load best-known token/expire (from server row + cache).
        const cached = readCache(server.id)
        const serverTok = server.token_gcp ?? ""
        const tokenToUse = serverTok || cached?.token || ""
        const expireToUse = cached && cached.token === tokenToUse ? cached.expire_time || "" : ""

        const expMs = parseExpireMs(expireToUse)
        const remaining = expMs != null ? expMs - Date.now() : null

        // If we have a token and it's still valid for >2h, just show popup to copy.
        if (tokenToUse && remaining != null && remaining > TWO_HOURS_MS) {
            setWorkstation(server.workstation_gcp ?? cached?.workstation ?? "")
            setToken(tokenToUse)
            setExpire(expireToUse)
            setNeedsInput(false)
            setOpen(true)
            return
        }

        // Otherwise, refresh token (this will also open the popup).
        await fetchToken(undefined)
    }

    return (
        <>
            <button
                type="button"
                className="flex w-full items-center text-sm px-2 py-2 hover:bg-accent hover:text-accent-foreground"
                onClick={onClickMenu}
                title="GCP Token"
            >
                <KeyRound className="h-4 w-4 mr-2" />
                <span>GCP Token</span>
            </button>

            <Dialog open={open} onOpenChange={handleOpen}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>GCP Token (server #{server.id})</DialogTitle>
                    </DialogHeader>

                    <div className="space-y-3">
                        {(server as any)?.oauth2_gg_ids?.length ? (
                            <div className="space-y-1">
                                <Label className="text-xs">oauth2_gg_id</Label>
                                <Input
                                    type="number"
                                    placeholder="0 (default)"
                                    value={credId}
                                    onChange={(e) => setCredId(parseInt(e.target.value || "0", 10) || 0)}
                                />
                                <div className="text-[11px] text-foreground/60 font-mono break-all">
                                    mapped: {JSON.stringify((server as any).oauth2_gg_ids)}
                                </div>
                            </div>
                        ) : null}
                        <div className="flex gap-2 flex-wrap">
                            <Button
                                type="button"
                                variant="secondary"
                                disabled={loading}
                                onClick={async () => {
                                    await fetchToken({
                                        workstation: workstation.trim() || undefined,
                                        ttl: ttl.trim() || undefined,
                                        oauth2_gg_id: credId > 0 ? credId : undefined,
                                    })
                                }}
                            >
                                Refresh token
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                disabled={!token}
                                onClick={async () => {
                                    try {
                                        await copyToClipboard(token)
                                        toast(t("CopiedToClipboard"))
                                    } catch (e: any) {
                                        console.error(e)
                                        toast(t("Error"), { description: t("ClipboardWriteFailed") })
                                    }
                                }}
                            >
                                {t("Copy")}
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                disabled={!token || !audHost}
                                onClick={async () => {
                                    try {
                                        const url = `https://${audHost}/?_workstationAccessToken=${encodeURIComponent(
                                            token,
                                        )}`
                                        await copyToClipboard(url)
                                        toast(t("CopiedToClipboard"))
                                    } catch (e: any) {
                                        console.error(e)
                                        toast(t("Error"), { description: t("ClipboardWriteFailed") })
                                    }
                                }}
                            >
                                Copy URL
                            </Button>
                        </div>

                        {expire ? <div className="text-xs text-foreground/60">expire_time: {expire}</div> : null}

                        <Textarea
                            value={token}
                            readOnly
                            placeholder="(token_gcp empty)"
                            className="font-mono text-xs resize-y"
                            rows={5}
                        />

                        {jwtInfo ? (
                            <div className="rounded-md border p-3 space-y-2">
                                <div className="text-xs font-medium opacity-80">JWT claims</div>
                                {"error" in jwtInfo && (jwtInfo as any).error ? (
                                    <div className="text-xs text-destructive">{(jwtInfo as any).error}</div>
                                ) : (
                                    <div className="grid gap-1 text-xs">
                                        <div className="flex gap-2">
                                            <div className="w-10 shrink-0 text-foreground/70 font-mono">aud</div>
                                            <div className="flex-1 font-mono break-all">
                                                {typeof (jwtInfo as any).aud === "string" || Array.isArray((jwtInfo as any).aud)
                                                    ? JSON.stringify((jwtInfo as any).aud)
                                                    : String((jwtInfo as any).aud ?? "-")}
                                            </div>
                                        </div>
                                        <div className="flex gap-2">
                                            <div className="w-10 shrink-0 text-foreground/70 font-mono">exp</div>
                                            <div className="flex-1 font-mono break-all">
                                                {(jwtInfo as any).exp ?? "-"}{" "}
                                                <span className="text-foreground/60">({fmtUnixSeconds((jwtInfo as any).exp)})</span>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : null}

                        {needsInput ? (
                            <div className="rounded-md border p-3 space-y-2">
                                <div className="text-xs text-foreground/70">
                                    Missing <span className="font-mono">workstation_gcp</span> on server. Please provide
                                    workstation (and optional ttl) then refresh token.
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs">workstation</Label>
                                    <Input
                                        placeholder="projects/<p>/locations/<loc>/workstationClusters/<c>/workstationConfigs/<cfg>/workstations/<ws>"
                                        value={workstation}
                                        onChange={(e) => setWorkstation(e.target.value)}
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs">ttl</Label>
                                    <Input placeholder="86400s" value={ttl} onChange={(e) => setTtl(e.target.value)} />
                                </div>
                            </div>
                        ) : null}

                        <div className="text-xs text-foreground/60">
                            Requires server <span className="font-mono">oauth2_gg_id</span> mapping.
                        </div>
                    </div>

                    <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
                        <DialogClose asChild>
                            <Button variant="secondary">{t("Close")}</Button>
                        </DialogClose>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    )
}

