import { listXtproTunnels, type XtproTunnelView } from "@/api/xtpro"
import { XtproTab } from "@/components/xtpro-tab"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { IconButton } from "@/components/xui/icon-button"
import { useAuth } from "@/hooks/useAuth"
import { useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import useSWR from "swr"

function fmtIso(v?: string) {
    if (!v) return "-"
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString()
}

function formatBytes(n: number) {
    if (!Number.isFinite(n) || n < 0) return "-"
    const units = ["B", "KB", "MB", "GB", "TB"]
    let v = n
    let i = 0
    while (v >= 1024 && i < units.length - 1) {
        v /= 1024
        i++
    }
    return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

export default function XtproTunnelsPage() {
    const { t } = useTranslation()
    const { profile } = useAuth()
    const isAdmin = (profile?.role ?? 1) === 0

    const [q, setQ] = useState("")

    const { data, error, isLoading, mutate } = useSWR<XtproTunnelView[]>(
        isAdmin ? "/api/v1/xtpro/tunnels" : null,
        async () => listXtproTunnels(),
        { revalidateOnFocus: false, revalidateOnReconnect: false },
    )

    useEffect(() => {
        if (error)
            toast(t("Error"), {
                description: (error as Error).message || t("Results.UnExpectedError"),
            })
    }, [error, t])

    const filtered = useMemo(() => {
        const list = data || []
        const qq = q.trim().toLowerCase()
        if (!qq) return list
        return list.filter((row) => {
            const hay = `${row.client_id} ${row.key} ${row.target} ${row.protocol} ${row.public_host} ${row.remote_ip}`.toLowerCase()
            return hay.includes(qq)
        })
    }, [data, q])

    return (
        <div className="px-3 pb-4">
            <div className="mt-6 mb-4 flex items-center gap-2">
                <div className="flex-1 min-w-0">
                    <XtproTab />
                </div>
                <IconButton icon="update" aria-label={t("Refresh")} title={t("Refresh")} onClick={() => mutate()} />
            </div>

            {!isAdmin ? (
                <div className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">{t("PermissionDenied")}</div>
            ) : (
                <div className="rounded-lg border bg-card p-3 sm:p-4 space-y-3">
                    <div className="flex flex-col sm:flex-row gap-3 sm:items-end sm:justify-between">
                        <div className="space-y-1 flex-1 max-w-md">
                            <label className="text-sm font-medium">{t("Search")}</label>
                            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="client_id / protocol / target..." />
                        </div>
                        <Button variant="secondary" type="button" onClick={() => setQ("")}>
                            {t("Reset")}
                        </Button>
                    </div>

                    {isLoading ? (
                        <div className="h-24 flex items-center justify-center text-sm">{t("Loading")}...</div>
                    ) : (
                        <div className="rounded-md border overflow-x-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="text-xs">client_id</TableHead>
                                        <TableHead className="text-xs">protocol</TableHead>
                                        <TableHead className="text-xs">target</TableHead>
                                        <TableHead className="text-xs">public</TableHead>
                                        <TableHead className="text-xs">remote_ip</TableHead>
                                        <TableHead className="text-xs">last_seen</TableHead>
                                        <TableHead className="text-xs">conn</TableHead>
                                        <TableHead className="text-xs">up</TableHead>
                                        <TableHead className="text-xs">down</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filtered.length ? (
                                        filtered.map((row) => (
                                            <TableRow key={`${row.client_id}-${row.public_port}-${row.protocol}`}>
                                                <TableCell className="text-xs font-mono whitespace-nowrap">{row.client_id}</TableCell>
                                                <TableCell className="text-xs">{row.protocol}</TableCell>
                                                <TableCell className="text-xs max-w-[220px] truncate" title={row.target}>
                                                    {row.target}
                                                </TableCell>
                                                <TableCell className="text-xs whitespace-nowrap">
                                                    {row.public_host}:{row.public_port}
                                                </TableCell>
                                                <TableCell className="text-xs font-mono">{row.remote_ip}</TableCell>
                                                <TableCell className="text-xs whitespace-nowrap">{fmtIso(row.last_seen)}</TableCell>
                                                <TableCell className="text-xs tabular-nums">{row.active_connections}</TableCell>
                                                <TableCell className="text-xs tabular-nums">{formatBytes(row.bytes_up)}</TableCell>
                                                <TableCell className="text-xs tabular-nums">{formatBytes(row.bytes_down)}</TableCell>
                                            </TableRow>
                                        ))
                                    ) : (
                                        <TableRow>
                                            <TableCell colSpan={9} className="h-24 text-center text-sm">
                                                {t("NoResults")}
                                            </TableCell>
                                        </TableRow>
                                    )}
                                </TableBody>
                            </Table>
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}
