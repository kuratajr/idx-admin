import { getXtproOverview, listXtproTunnels, type XtproOverview, type XtproTunnelView } from "@/api/xtpro"
import { XtproTab } from "@/components/xtpro-tab"
import { Button } from "@/components/ui/button"
import { IconButton } from "@/components/xui/icon-button"
import { useAuth } from "@/hooks/useAuth"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table"
import { useEffect, useMemo, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import useSWR from "swr"

function fmtIso(v?: string) {
    if (!v) return "-"
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? v : d.toLocaleString()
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

function formatUptimeSeconds(sec: number) {
    if (!Number.isFinite(sec) || sec < 0) return "-"
    const s = Math.floor(sec % 60)
    const m = Math.floor((sec / 60) % 60)
    const h = Math.floor((sec / 3600) % 24)
    const d = Math.floor(sec / 86400)
    if (d > 0) return `${d}d ${h}h ${m}m`
    if (h > 0) return `${h}h ${m}m ${s}s`
    if (m > 0) return `${m}m ${s}s`
    return `${s}s`
}

type TrafficPoint = {
    label: string
    uploadMB: number
    downloadMB: number
}

function formatTrafficTick(d: Date) {
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit", second: "2-digit" })
}

type TrafficCoord = { x: number; y: number }

function buildTrafficCoords(
    points: TrafficPoint[],
    key: "uploadMB" | "downloadMB",
    maxY: number,
    height: number,
): TrafficCoord[] {
    if (!points.length) return []
    const clamp = (v: number) => Math.max(0, Math.min(height, v))
    const yAt = (point: TrafficPoint) => {
        const raw = point[key]
        const y = maxY <= 0 ? height : height - (raw / maxY) * height
        return clamp(y)
    }
    if (points.length === 1) {
        const y = yAt(points[0])
        return [
            { x: 0, y },
            { x: 100, y },
        ]
    }
    return points.map((point, index) => ({
        x: (index / (points.length - 1)) * 100,
        y: yAt(point),
    }))
}

/** Marker positions at actual samples only (for dots). */
function buildMarkerCoords(
    points: TrafficPoint[],
    key: "uploadMB" | "downloadMB",
    maxY: number,
    height: number,
): TrafficCoord[] {
    if (!points.length) return []
    const clamp = (v: number) => Math.max(0, Math.min(height, v))
    const yAt = (point: TrafficPoint) => {
        const raw = point[key]
        const y = maxY <= 0 ? height : height - (raw / maxY) * height
        return clamp(y)
    }
    if (points.length === 1) {
        return [{ x: 50, y: yAt(points[0]) }]
    }
    return points.map((point, index) => ({
        x: (index / (points.length - 1)) * 100,
        y: yAt(point),
    }))
}

/** Smooth cubic path through sampling points (Catmull-Rom–style tangents). */
function smoothLinePath(pts: TrafficCoord[]): string {
    if (pts.length === 0) return ""
    if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`
    if (pts.length === 2) return `M ${pts[0].x} ${pts[0].y} L ${pts[1].x} ${pts[1].y}`
    let d = `M ${pts[0].x} ${pts[0].y}`
    for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[Math.max(0, i - 1)]
        const p1 = pts[i]
        const p2 = pts[i + 1]
        const p3 = pts[Math.min(pts.length - 1, i + 2)]
        const cp1x = p1.x + (p2.x - p0.x) / 6
        const cp1y = p1.y + (p2.y - p0.y) / 6
        const cp2x = p2.x - (p3.x - p1.x) / 6
        const cp2y = p2.y - (p3.y - p1.y) / 6
        d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`
    }
    return d
}

export default function XtproOverviewPage() {
    const { t } = useTranslation()
    const { profile } = useAuth()
    const isAdmin = (profile?.role ?? 1) === 0
    const [trafficPoints, setTrafficPoints] = useState<TrafficPoint[]>([])
    const previousTotalsRef = useRef<{ up: number; down: number } | null>(null)

    const { data, error, isLoading, mutate } = useSWR<XtproOverview>(
        isAdmin ? "/api/v1/xtpro/overview" : null,
        async () => getXtproOverview(),
        { revalidateOnFocus: false, revalidateOnReconnect: false, refreshInterval: isAdmin ? 2000 : 0 },
    )

    const { data: tunnels, error: tunnelsError } = useSWR<XtproTunnelView[]>(
        isAdmin ? "/api/v1/xtpro/tunnels" : null,
        async () => listXtproTunnels(),
        { revalidateOnFocus: false, revalidateOnReconnect: false, refreshInterval: isAdmin ? 5000 : 0 },
    )

    useEffect(() => {
        if (error)
            toast(t("Error"), {
                description: (error as Error).message || t("Results.UnExpectedError"),
            })
    }, [error, t])

    useEffect(() => {
        if (tunnelsError)
            toast(t("Error"), {
                description: (tunnelsError as Error).message || t("Results.UnExpectedError"),
            })
    }, [tunnelsError, t])

    const snap = data?.snapshot

    const tunnelPreview = useMemo(() => (tunnels ?? snap?.tunnels ?? []).slice(0, 10), [tunnels, snap?.tunnels])
    const maxTrafficMB = useMemo(() => {
        const vals = trafficPoints.flatMap((p) => [p.uploadMB, p.downloadMB])
        return Math.max(1, ...vals)
    }, [trafficPoints])
    const uploadCoords = useMemo(
        () => buildTrafficCoords(trafficPoints, "uploadMB", maxTrafficMB, 36),
        [trafficPoints, maxTrafficMB],
    )
    const downloadCoords = useMemo(
        () => buildTrafficCoords(trafficPoints, "downloadMB", maxTrafficMB, 36),
        [trafficPoints, maxTrafficMB],
    )
    const uploadMarkers = useMemo(
        () => buildMarkerCoords(trafficPoints, "uploadMB", maxTrafficMB, 36),
        [trafficPoints, maxTrafficMB],
    )
    const downloadMarkers = useMemo(
        () => buildMarkerCoords(trafficPoints, "downloadMB", maxTrafficMB, 36),
        [trafficPoints, maxTrafficMB],
    )
    const uploadPath = useMemo(() => smoothLinePath(uploadCoords), [uploadCoords])
    const downloadPath = useMemo(() => smoothLinePath(downloadCoords), [downloadCoords])

    useEffect(() => {
        if (!snap) return
        const current = {
            up: snap.total_bytes_up ?? 0,
            down: snap.total_bytes_down ?? 0,
        }
        const prev = previousTotalsRef.current
        previousTotalsRef.current = current
        if (!prev) return

        const uploadMB = Math.max(0, current.up - prev.up) / (1024 * 1024)
        const downloadMB = Math.max(0, current.down - prev.down) / (1024 * 1024)
        const nextPoint: TrafficPoint = {
            label: formatTrafficTick(new Date()),
            uploadMB,
            downloadMB,
        }
        setTrafficPoints((prevPoints) => [...prevPoints.slice(-9), nextPoint])
    }, [snap])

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
            ) : isLoading ? (
                <div className="rounded-lg border bg-card p-8 text-center text-sm">{t("Loading")}...</div>
            ) : !data ? (
                <div className="rounded-lg border bg-card p-4 text-sm">{t("NoResults")}</div>
            ) : (
                <div className="space-y-4">
                    <div className="rounded-2xl border bg-card p-4 sm:p-6 space-y-4">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <div className="text-xl font-semibold">{t("XtproRealtimeTraffic")}</div>
                            </div>
                            <div className="text-xs text-muted-foreground text-right">
                                {t("XtproRealtimeTrafficHint")}
                            </div>
                        </div>

                        <div className="space-y-3">
                            <div className="flex items-center justify-center gap-4 text-xs">
                                <div className="flex items-center gap-2">
                                    <span className="inline-block h-3 w-8 rounded-sm border-2 border-cyan-400" />
                                    <span>{t("XtproUploadMB")}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="inline-block h-3 w-8 rounded-sm border-2 border-emerald-400" />
                                    <span>{t("XtproDownloadMB")}</span>
                                </div>
                            </div>

                            <div className="rounded-xl border bg-slate-950/40 p-3">
                                <svg viewBox="0 0 100 36" className="w-full h-64 text-muted-foreground">
                                    {/* Grid kept for structure; fully invisible (opacity 0). */}
                                    {[0, 1, 2, 3, 4, 5].map((i) => {
                                        const y = i * 7.2
                                        return (
                                            <line
                                                key={`gh-${i}`}
                                                x1="0"
                                                y1={y}
                                                x2="100"
                                                y2={y}
                                                stroke="currentColor"
                                                strokeOpacity={0}
                                                strokeWidth="0.2"
                                            />
                                        )
                                    })}
                                    {trafficPoints.map((_, i) => {
                                        const x =
                                            trafficPoints.length <= 1 ? 0 : (i / (trafficPoints.length - 1)) * 100
                                        return (
                                            <line
                                                key={`gv-${i}`}
                                                x1={x}
                                                y1="0"
                                                x2={x}
                                                y2="36"
                                                stroke="currentColor"
                                                strokeOpacity={0}
                                                strokeWidth="0.2"
                                            />
                                        )
                                    })}
                                    {uploadPath ? (
                                        <path
                                            fill="none"
                                            stroke="#22d3ee"
                                            strokeWidth="0.45"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            d={uploadPath}
                                            vectorEffect="non-scaling-stroke"
                                        />
                                    ) : null}
                                    {downloadPath ? (
                                        <path
                                            fill="none"
                                            stroke="#34d399"
                                            strokeWidth="0.45"
                                            strokeLinecap="round"
                                            strokeLinejoin="round"
                                            d={downloadPath}
                                            vectorEffect="non-scaling-stroke"
                                        />
                                    ) : null}
                                    {uploadMarkers.map((p, i) => (
                                        <circle
                                            key={`u-${i}`}
                                            cx={p.x}
                                            cy={p.y}
                                            r={0.75}
                                            fill="#0e749e"
                                            stroke="#22d3ee"
                                            strokeWidth={0.25}
                                            vectorEffect="non-scaling-stroke"
                                        />
                                    ))}
                                    {downloadMarkers.map((p, i) => (
                                        <circle
                                            key={`d-${i}`}
                                            cx={p.x}
                                            cy={p.y}
                                            r={0.75}
                                            fill="#047857"
                                            stroke="#34d399"
                                            strokeWidth={0.25}
                                            vectorEffect="non-scaling-stroke"
                                        />
                                    ))}
                                </svg>
                                <div className="mt-2 flex justify-between gap-2 text-[10px] text-muted-foreground">
                                    {trafficPoints.length ? (
                                        trafficPoints.map((point, i) => (
                                            <span key={`${point.label}-${i}`} className="truncate">
                                                {point.label}
                                            </span>
                                        ))
                                    ) : (
                                        <span>{t("XtproWaitingForTrafficData")}</span>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="rounded-lg border bg-card p-3 sm:p-4">
                        <div className="text-sm font-medium mb-3 opacity-90">{t("XtproOverview")}</div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-sm">
                            <div className="rounded-md border bg-muted/20 p-3">
                                <div className="text-xs text-muted-foreground">{t("XtproActiveTunnels")}</div>
                                <div className="text-lg font-semibold tabular-nums">{snap?.active_tunnels ?? 0}</div>
                            </div>
                            <div className="rounded-md border bg-muted/20 p-3">
                                <div className="text-xs text-muted-foreground">{t("XtproActiveUsers")}</div>
                                <div className="text-lg font-semibold tabular-nums">{snap?.active_users ?? 0}</div>
                            </div>
                            <div className="rounded-md border bg-muted/20 p-3">
                                <div className="text-xs text-muted-foreground">{t("XtproTotalConnections")}</div>
                                <div className="text-lg font-semibold tabular-nums">{snap?.total_connections ?? 0}</div>
                            </div>
                            <div className="rounded-md border bg-muted/20 p-3">
                                <div className="text-xs text-muted-foreground">{t("XtproDatabaseUsers")}</div>
                                <div className="text-lg font-semibold tabular-nums">{snap?.database_users ?? "-"}</div>
                            </div>
                            <div className="rounded-md border bg-muted/20 p-3">
                                <div className="text-xs text-muted-foreground">{t("XtproBytesUp")}</div>
                                <div className="text-lg font-semibold tabular-nums">{formatBytes(snap?.total_bytes_up ?? 0)}</div>
                            </div>
                            <div className="rounded-md border bg-muted/20 p-3">
                                <div className="text-xs text-muted-foreground">{t("XtproBytesDown")}</div>
                                <div className="text-lg font-semibold tabular-nums">{formatBytes(snap?.total_bytes_down ?? 0)}</div>
                            </div>
                            <div className="rounded-md border bg-muted/20 p-3 sm:col-span-2">
                                <div className="text-xs text-muted-foreground">{t("XtproUptime")}</div>
                                <div className="text-lg font-semibold">
                                    {formatUptimeSeconds(snap?.uptime_seconds ?? 0)}
                                    <span className="ml-2 text-xs font-normal text-muted-foreground font-mono">
                                        ({snap?.uptime ?? "-"})
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {tunnelPreview.length > 0 ? (
                        <div className="rounded-lg border bg-card p-3 sm:p-4 space-y-2">
                            <div className="text-sm font-medium opacity-90">{t("XtproTunnelPreview")}</div>
                            <div className="rounded-md border overflow-x-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="text-xs">client_id</TableHead>
                                            <TableHead className="text-xs">protocol</TableHead>
                                            <TableHead className="text-xs">target</TableHead>
                                            <TableHead className="text-xs">last_seen</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {tunnelPreview.map((row, i) => (
                                            <TableRow key={`${row.client_id}-${i}`}>
                                                <TableCell className="text-xs font-mono">{row.client_id}</TableCell>
                                                <TableCell className="text-xs">{row.protocol}</TableCell>
                                                <TableCell className="text-xs max-w-[200px] truncate" title={row.target}>
                                                    {row.target}
                                                </TableCell>
                                                <TableCell className="text-xs">{fmtIso(row.last_seen)}</TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </div>
                            <Button variant="link" className="text-xs h-auto p-0" asChild>
                                <Link to="/dashboard/xtpro/tunnels">{t("XtproSeeAllTunnels")}</Link>
                            </Button>
                        </div>
                    ) : null}
                </div>
            )}
        </div>
    )
}
