import { listXtproUsers, type XtproUserView } from "@/api/xtpro"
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

function maskKey(key?: string) {
    if (!key) return "-"
    if (key.length <= 8) return "••••••••"
    return `${key.slice(0, 4)}…${key.slice(-4)}`
}

export default function XtproUsersPage() {
    const { t } = useTranslation()
    const { profile } = useAuth()
    const isAdmin = (profile?.role ?? 1) === 0

    const [q, setQ] = useState("")
    const [revealId, setRevealId] = useState<string | null>(null)

    const { data, error, isLoading, mutate } = useSWR<XtproUserView[]>(
        isAdmin ? "/api/v1/xtpro/users" : null,
        async () => listXtproUsers(),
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
            const hay = `${row.id} ${row.username} ${row.email} ${row.role}`.toLowerCase()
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
                            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="username / email / id..." />
                        </div>
                        <Button variant="secondary" type="button" onClick={() => setQ("")}>
                            {t("Reset")}
                        </Button>
                    </div>

                    <p className="text-xs text-muted-foreground">{t("XtproApiKeyHint")}</p>

                    {isLoading ? (
                        <div className="h-24 flex items-center justify-center text-sm">{t("Loading")}...</div>
                    ) : (
                        <div className="rounded-md border overflow-x-auto">
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="text-xs">id</TableHead>
                                        <TableHead className="text-xs">username</TableHead>
                                        <TableHead className="text-xs">email</TableHead>
                                        <TableHead className="text-xs">role</TableHead>
                                        <TableHead className="text-xs">api_key</TableHead>
                                        <TableHead className="text-xs">created_at</TableHead>
                                        <TableHead className="text-xs">updated_at</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filtered.length ? (
                                        filtered.map((row) => {
                                            const revealed = revealId === row.id
                                            return (
                                                <TableRow key={row.id}>
                                                    <TableCell className="text-xs font-mono">{row.id}</TableCell>
                                                    <TableCell className="text-xs">{row.username}</TableCell>
                                                    <TableCell className="text-xs">{row.email || "-"}</TableCell>
                                                    <TableCell className="text-xs">{row.role}</TableCell>
                                                    <TableCell className="text-xs font-mono max-w-[240px]">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <span className="truncate" title={revealed ? row.api_key : undefined}>
                                                                {revealed ? row.api_key || "-" : maskKey(row.api_key)}
                                                            </span>
                                                            {row.api_key ? (
                                                                <Button
                                                                    size="sm"
                                                                    variant="outline"
                                                                    className="h-6 text-[10px] px-2"
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setRevealId((cur) => (cur === row.id ? null : row.id))
                                                                    }
                                                                >
                                                                    {revealed ? t("Hide") : t("Show")}
                                                                </Button>
                                                            ) : null}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="text-xs whitespace-nowrap">{fmtIso(row.created_at)}</TableCell>
                                                    <TableCell className="text-xs whitespace-nowrap">{fmtIso(row.updated_at)}</TableCell>
                                                </TableRow>
                                            )
                                        })
                                    ) : (
                                        <TableRow>
                                            <TableCell colSpan={7} className="h-24 text-center text-sm">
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
