import { listIdxMetaRuns, type IdxMetaRun, type IdxMetaRunStatus } from "@/api/idx-meta-runs"
import { swrFetcher } from "@/api/api"
import { IdxTab } from "@/components/idx-tab"
import { Badge } from "@/components/ui/badge"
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
import { ScrollArea } from "@/components/ui/scroll-area"
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { IconButton } from "@/components/xui/icon-button"
import { useAuth } from "@/hooks/useAuth"
import type { ModelServer } from "@/types"
import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import useSWR from "swr"

function toUnix(v: string): number {
    const d = new Date(v)
    const t = d.getTime()
    return Number.isNaN(t) ? 0 : Math.floor(t / 1000)
}

function fmtIso(v?: string) {
    if (!v) return "-"
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? v : d.toLocaleString()
}

const statuses: Array<"all" | IdxMetaRunStatus> = ["all", "skipped", "dispatched", "fetched", "success", "failed"]

export default function IdxMetaLogsPage() {
    const { t } = useTranslation()
    const { profile } = useAuth()
    const isAdmin = (profile?.role ?? 1) === 0

    const { data: servers } = useSWR<ModelServer[]>(isAdmin ? "/api/v1/server" : null, swrFetcher)
    const serverNameById = useMemo(() => {
        const m = new Map<number, string>()
        for (const s of servers || []) m.set(s.id, s.name)
        return m
    }, [servers])

    const [workspaceSlug, setWorkspaceSlug] = useState("")
    const [serverId, setServerId] = useState<string>("all")
    const [status, setStatus] = useState<"all" | IdxMetaRunStatus>("all")
    const [from, setFrom] = useState("")
    const [to, setTo] = useState("")
    const [limit, setLimit] = useState(50)
    const [offset, setOffset] = useState(0)

    const queryKey = useMemo(() => {
        const p = new URLSearchParams()
        if (workspaceSlug.trim()) p.set("workspace_slug", workspaceSlug.trim())
        if (serverId !== "all") p.set("server_id", serverId)
        if (status !== "all") p.set("status", status)
        if (from) p.set("from", String(toUnix(from)))
        if (to) p.set("to", String(toUnix(to)))
        p.set("limit", String(limit))
        p.set("offset", String(offset))
        return `/api/v1/idx/meta-runs?${p.toString()}`
    }, [workspaceSlug, serverId, status, from, to, limit, offset])

    const {
        data: runs,
        error,
        isLoading,
        mutate,
    } = useSWR<IdxMetaRun[]>(isAdmin ? queryKey : null, async () => {
        return listIdxMetaRuns({
            workspace_slug: workspaceSlug.trim() || undefined,
            server_id: serverId === "all" ? undefined : parseInt(serverId),
            status: status === "all" ? undefined : status,
            from: from ? toUnix(from) : undefined,
            to: to ? toUnix(to) : undefined,
            limit,
            offset,
        })
    }, { revalidateOnFocus: false, revalidateOnReconnect: false })

    const [detailOpen, setDetailOpen] = useState(false)
    const [active, setActive] = useState<IdxMetaRun | null>(null)

    const openDetail = (r: IdxMetaRun) => {
        setActive(r)
        setDetailOpen(true)
    }

    const statusBadgeVariant = (st: string) => {
        switch (st) {
            case "success":
                return "default"
            case "failed":
                return "destructive"
            case "fetched":
                return "secondary"
            case "dispatched":
                return "outline"
            default:
                return "secondary"
        }
    }

    return (
        <div className="px-3 pb-4">
            <div className="mt-6 mb-4 flex items-center gap-2">
                <div className="flex-1 min-w-0">
                    <IdxTab />
                </div>
                <div className="flex flex-wrap gap-2 sm:ml-auto">
                    <IconButton icon="update" aria-label={t("Refresh")} title={t("Refresh")} onClick={async () => mutate()} />
                </div>
            </div>

            {!isAdmin ? (
                <div className="rounded-md border p-4 text-sm text-foreground/70">{t("PermissionDenied")}</div>
            ) : (
                <div className="space-y-3">
                    <div className="rounded-lg border bg-card p-3 sm:p-4 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                            <div className="sm:col-span-4 space-y-1">
                                <label className="text-sm font-medium">workspace_slug</label>
                                <Input value={workspaceSlug} onChange={(e) => setWorkspaceSlug(e.target.value)} placeholder="dev-a" />
                            </div>
                            <div className="sm:col-span-4 space-y-1">
                                <label className="text-sm font-medium">{t("Server")}</label>
                                <Select value={serverId} onValueChange={setServerId}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="All" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All</SelectItem>
                                        {(servers || []).map((s) => (
                                            <SelectItem key={s.id} value={String(s.id)}>
                                                {s.name} (#{s.id})
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="sm:col-span-4 space-y-1">
                                <label className="text-sm font-medium">status</label>
                                <Select value={status} onValueChange={(v) => setStatus(v as any)}>
                                    <SelectTrigger>
                                        <SelectValue placeholder="All" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {statuses.map((s) => (
                                            <SelectItem key={s} value={s}>
                                                {s}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="sm:col-span-4 space-y-1">
                                <label className="text-sm font-medium">from</label>
                                <Input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} />
                            </div>
                            <div className="sm:col-span-4 space-y-1">
                                <label className="text-sm font-medium">to</label>
                                <Input type="datetime-local" value={to} onChange={(e) => setTo(e.target.value)} />
                            </div>
                            <div className="sm:col-span-2 space-y-1">
                                <label className="text-sm font-medium">limit</label>
                                <Input
                                    type="number"
                                    value={limit}
                                    min={1}
                                    max={200}
                                    onChange={(e) => setLimit(Math.max(1, Math.min(200, parseInt(e.target.value || "50"))))}
                                />
                            </div>
                            <div className="sm:col-span-2 space-y-1">
                                <label className="text-sm font-medium">offset</label>
                                <Input
                                    type="number"
                                    value={offset}
                                    min={0}
                                    onChange={(e) => setOffset(Math.max(0, parseInt(e.target.value || "0")))}
                                />
                            </div>
                        </div>
                        {error ? (
                            <div className="text-sm text-destructive">{t("Results.ErrorFetchingResource", { error: error.message })}</div>
                        ) : null}
                        <div className="flex gap-2 flex-wrap">
                            <Button
                                variant="secondary"
                                onClick={async () => {
                                    setOffset(0)
                                    await mutate()
                                }}
                            >
                                Apply
                            </Button>
                            <Button
                                variant="secondary"
                                onClick={async () => {
                                    setWorkspaceSlug("")
                                    setServerId("all")
                                    setStatus("all")
                                    setFrom("")
                                    setTo("")
                                    setLimit(50)
                                    setOffset(0)
                                    await mutate()
                                }}
                            >
                                Clear
                            </Button>
                        </div>
                    </div>

                    <div className="rounded-lg border bg-card">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>ID</TableHead>
                                    <TableHead>{t("Server")}</TableHead>
                                    <TableHead>workspace</TableHead>
                                    <TableHead>status</TableHead>
                                    <TableHead>dispatched_at</TableHead>
                                    <TableHead>fetched_at</TableHead>
                                    <TableHead>finished_at</TableHead>
                                    <TableHead>{t("Actions")}</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {isLoading ? (
                                    <TableRow>
                                        <TableCell colSpan={8} className="h-24 text-center">
                                            {t("Loading")}...
                                        </TableCell>
                                    </TableRow>
                                ) : (runs || []).length ? (
                                    (runs || []).map((r) => (
                                        <TableRow key={r.id}>
                                            <TableCell className="text-xs">{r.id}</TableCell>
                                            <TableCell className="text-xs">
                                                {serverNameById.get(r.server_id) || `#${r.server_id}`}
                                            </TableCell>
                                            <TableCell className="text-xs">{r.workspace_slug}</TableCell>
                                            <TableCell className="text-xs">
                                                <Badge variant={statusBadgeVariant(r.status) as any}>{r.status}</Badge>
                                            </TableCell>
                                            <TableCell className="text-xs">{fmtIso(r.dispatched_at)}</TableCell>
                                            <TableCell className="text-xs">{fmtIso(r.fetched_at)}</TableCell>
                                            <TableCell className="text-xs">{fmtIso(r.finished_at)}</TableCell>
                                            <TableCell className="text-xs">
                                                <Button size="sm" variant="secondary" onClick={() => openDetail(r)}>
                                                    {t("Details")}
                                                </Button>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={8} className="h-24 text-center">
                                            {t("NoResults")}
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>

                    <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
                        <DialogContent className="max-w-3xl h-[85vh] sm:max-h-[85vh] overflow-hidden flex flex-col">
                            <DialogHeader>
                                <DialogTitle>
                                    Meta run #{active?.id ?? "-"}{" "}
                                    {active?.status ? <Badge variant={statusBadgeVariant(active.status) as any}>{active.status}</Badge> : null}
                                </DialogTitle>
                            </DialogHeader>
                            {active ? (
                                <div className="flex-1 min-h-0 overflow-hidden space-y-3">
                                    <div className="rounded-md border bg-muted/20 p-3 text-sm shrink-0">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
                                            <div className="min-w-0">
                                                <span className="font-medium">server</span>:{" "}
                                                <span className="break-all">
                                                    {serverNameById.get(active.server_id) || `#${active.server_id}`}
                                                </span>
                                            </div>
                                            <div className="min-w-0">
                                                <span className="font-medium">workspace</span>:{" "}
                                                <span className="break-all">{active.workspace_slug}</span>
                                            </div>
                                            <div className="min-w-0">
                                                <span className="font-medium">boot_time</span>: {active.boot_time}
                                            </div>
                                            <div className="min-w-0">
                                                <span className="font-medium">successful</span>:{" "}
                                                {typeof active.successful === "boolean" ? String(active.successful) : "-"}
                                            </div>
                                            <div className="min-w-0">
                                                <span className="font-medium">dispatched</span>: {fmtIso(active.dispatched_at)}
                                            </div>
                                            <div className="min-w-0">
                                                <span className="font-medium">fetched</span>: {fmtIso(active.fetched_at)}
                                            </div>
                                            <div className="min-w-0">
                                                <span className="font-medium">finished</span>: {fmtIso(active.finished_at)}
                                            </div>
                                            <div className="min-w-0">
                                                <span className="font-medium">updated</span>: {fmtIso(active.updated_at)}
                                            </div>
                                        </div>
                                    </div>

                                    {active.error ? (
                                        <div className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm whitespace-pre-wrap break-words shrink-0">
                                            <div className="font-medium text-destructive">error</div>
                                            <div className="mt-1">{active.error}</div>
                                        </div>
                                    ) : null}

                                    <div className="flex-1 min-h-0 flex flex-col gap-3">
                                        <div className="shrink-0 flex flex-col gap-2">
                                            <div className="flex items-center justify-between gap-2 shrink-0">
                                                <div className="text-sm font-medium">output</div>
                                                <Button
                                                    size="sm"
                                                    variant="secondary"
                                                    disabled={!active.output}
                                                    onClick={async () => {
                                                        await navigator.clipboard.writeText(active.output || "")
                                                        toast(t("Success"))
                                                    }}
                                                >
                                                    {t("Copy")}
                                                </Button>
                                            </div>
                                            <Textarea
                                                value={active.output || ""}
                                                readOnly
                                                placeholder="(no output)"
                                                className="font-mono text-xs sm:text-sm resize-none h-[22vh] sm:h-[32vh]"
                                            />
                                        </div>

                                        {active.command ? (
                                            <div className="flex-1 min-h-0 flex flex-col gap-2">
                                                <div className="flex items-center justify-between gap-2 shrink-0">
                                                    <div className="text-sm font-medium">command</div>
                                                    <Button
                                                        size="sm"
                                                        variant="secondary"
                                                        onClick={async () => {
                                                            await navigator.clipboard.writeText(active.command || "")
                                                            toast(t("Success"))
                                                        }}
                                                    >
                                                        {t("Copy")}
                                                    </Button>
                                                </div>
                                                <ScrollArea className="rounded-md border flex-1 min-h-0 h-[20vh] sm:h-[26vh]">
                                                    <div className="p-3 text-xs font-mono whitespace-pre-wrap break-all">
                                                        {active.command}
                                                    </div>
                                                </ScrollArea>
                                            </div>
                                        ) : null}
                                    </div>
                                </div>
                            ) : null}
                            <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
                                <DialogClose asChild>
                                    <Button variant="secondary">{t("Close")}</Button>
                                </DialogClose>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </div>
            )}
        </div>
    )
}

