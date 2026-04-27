import {
    deleteOauth2CredentialGrant,
    listMyOauth2Credentials,
    listOauth2CredentialGrants,
    listOauth2Credentials,
    revokeOauth2Credential,
    upsertOauth2CredentialGrant,
    type Oauth2Credential,
    type Oauth2CredentialGrant,
    type Oauth2GrantGranteeType,
    type Oauth2GrantPerm,
} from "@/api/oauth2-vault"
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
import { getOauth2RedirectURL, Oauth2RequestType } from "@/api/oauth2"
import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import useSWR from "swr"
import type { ModelUser } from "@/types"
import { swrFetcher } from "@/api/api"

function fmtIso(v?: string) {
    if (!v) return "-"
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? v : d.toLocaleString()
}

function providerFilterGoogle(list: Oauth2Credential[] | undefined) {
    return (list || []).filter((x) => (x.provider || "").toLowerCase() === "google")
}

export default function IdxOauth2GGPage() {
    const { t } = useTranslation()
    const { profile } = useAuth()
    const isAdmin = (profile?.role ?? 1) === 0

    const [scope, setScope] = useState<"my" | "all">(isAdmin ? "all" : "my")
    const effectiveScope = isAdmin ? scope : "my"

    const [q, setQ] = useState("")
    const [revokedFilter, setRevokedFilter] = useState<"all" | "active" | "revoked">("all")

    const {
        data: credsRaw,
        isLoading,
        error,
        mutate,
    } = useSWR<Oauth2Credential[]>(
        effectiveScope === "all" ? `/api/v1/oauth2/credentials?provider=google&revoked=${revokedFilter}` : "/api/v1/oauth2/my-credentials",
        async () => {
            if (effectiveScope === "all") {
                return listOauth2Credentials({
                    provider: "google",
                    revoked: revokedFilter === "all" ? undefined : revokedFilter === "revoked",
                } as any)
            }
            const mine = await listMyOauth2Credentials()
            return mine
        },
        { revalidateOnFocus: false, revalidateOnReconnect: false },
    )

    const creds = useMemo(() => {
        const list = effectiveScope === "all" ? (credsRaw || []) : providerFilterGoogle(credsRaw)
        const qq = q.trim().toLowerCase()
        if (!qq) return list
        return list.filter((c) => {
            const s = `${c.id} ${c.external_account_id} ${c.email ?? ""} ${c.display_name ?? ""}`.toLowerCase()
            return s.includes(qq)
        })
    }, [credsRaw, effectiveScope, q])

    const [detailOpen, setDetailOpen] = useState(false)
    const [active, setActive] = useState<Oauth2Credential | null>(null)

    const openDetail = (c: Oauth2Credential) => {
        setActive(c)
        setDetailOpen(true)
    }

    const [revokeOpen, setRevokeOpen] = useState(false)
    const [revokeReason, setRevokeReason] = useState("")

    const [grantsOpen, setGrantsOpen] = useState(false)
    const [grantsLoading, setGrantsLoading] = useState(false)
    const [grants, setGrants] = useState<Oauth2CredentialGrant[]>([])
    const [grantType, setGrantType] = useState<Oauth2GrantGranteeType>("user")
    const [grantId, setGrantId] = useState("0")
    const [grantPerm, setGrantPerm] = useState<Oauth2GrantPerm>("use")

    const { data: users } = useSWR<ModelUser[]>(isAdmin ? "/api/v1/user" : null, swrFetcher, {
        revalidateOnFocus: false,
        revalidateOnReconnect: false,
    })
    const roleOptions = useMemo(() => {
        const set = new Set<number>()
        for (const u of users || []) set.add(u.role ?? 0)
        return Array.from(set).sort((a, b) => a - b)
    }, [users])

    const loadGrants = async (credId: number) => {
        setGrantsLoading(true)
        try {
            const list = await listOauth2CredentialGrants(credId)
            setGrants(list)
        } finally {
            setGrantsLoading(false)
        }
    }

    return (
        <div className="px-3 pb-4">
            <div className="mt-6 mb-4 flex items-center gap-2">
                <div className="flex-1 min-w-0">
                    <IdxTab />
                </div>
                <div className="flex gap-2 shrink-0">
                    {!!profile ? (
                        <Button
                            variant="secondary"
                            onClick={async () => {
                                try {
                                    const resp = await getOauth2RedirectURL("google", Oauth2RequestType.BIND)
                                    if (resp?.redirect) {
                                        window.location.href = resp.redirect
                                    } else {
                                        toast(t("Error"), { description: t("Results.UnExpectedError") })
                                    }
                                } catch (e: any) {
                                    console.error(e)
                                    toast(t("Error"), { description: e?.message || t("Results.UnExpectedError") })
                                }
                            }}
                        >
                            Bind Google
                        </Button>
                    ) : null}
                    <IconButton icon="update" aria-label={t("Refresh")} title={t("Refresh")} onClick={async () => mutate()} />
                </div>
            </div>

            <div className="rounded-lg border bg-card p-3 sm:p-4 space-y-3">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="flex flex-col sm:flex-row gap-3 sm:items-end flex-1 min-w-0">
                        {isAdmin ? (
                            <div className="space-y-1 w-full sm:w-48">
                                <label className="text-sm font-medium">scope</label>
                                <Select value={scope} onValueChange={(v) => setScope(v as any)}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">all</SelectItem>
                                        <SelectItem value="my">my</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        ) : null}
                        {effectiveScope === "all" ? (
                            <div className="space-y-1 w-full sm:w-48">
                                <label className="text-sm font-medium">status</label>
                                <Select value={revokedFilter} onValueChange={(v) => setRevokedFilter(v as any)}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">all</SelectItem>
                                        <SelectItem value="active">active</SelectItem>
                                        <SelectItem value="revoked">revoked</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        ) : null}
                        <div className="space-y-1 w-full sm:max-w-sm">
                            <label className="text-sm font-medium">search</label>
                            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="id / email / name..." />
                        </div>
                    </div>
                    {error ? <div className="text-sm text-destructive">{error.message}</div> : null}
                </div>

                <div className="rounded-lg border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>ID</TableHead>
                                <TableHead>Account</TableHead>
                                <TableHead>Email</TableHead>
                                <TableHead>Revoked</TableHead>
                                <TableHead>Expires</TableHead>
                                <TableHead>Updated</TableHead>
                                <TableHead>{t("Actions")}</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={7} className="h-24 text-center">
                                        {t("Loading")}...
                                    </TableCell>
                                </TableRow>
                            ) : creds.length ? (
                                creds.map((c) => (
                                    <TableRow key={c.id}>
                                        <TableCell className="text-xs">{c.id}</TableCell>
                                        <TableCell className="text-xs">{c.external_account_id}</TableCell>
                                        <TableCell className="text-xs">{c.email || "-"}</TableCell>
                                        <TableCell className="text-xs">
                                            {c.revoked ? <Badge variant="destructive">revoked</Badge> : <Badge variant="secondary">active</Badge>}
                                        </TableCell>
                                        <TableCell className="text-xs">{fmtIso(c.expires_at)}</TableCell>
                                        <TableCell className="text-xs">{fmtIso(c.updated_at)}</TableCell>
                                        <TableCell className="text-xs">
                                            <div className="flex gap-2">
                                                <Button size="sm" variant="secondary" onClick={() => openDetail(c)}>
                                                    {t("Details")}
                                                </Button>
                                                {isAdmin ? (
                                                    <>
                                                        <Button
                                                            size="sm"
                                                            variant="secondary"
                                                            onClick={async () => {
                                                                setActive(c)
                                                                setGrantsOpen(true)
                                                                await loadGrants(c.id)
                                                            }}
                                                        >
                                                            Grants
                                                        </Button>
                                                        <Button
                                                            size="sm"
                                                            variant="destructive"
                                                            disabled={c.revoked}
                                                            onClick={() => {
                                                                setActive(c)
                                                                setRevokeReason("")
                                                                setRevokeOpen(true)
                                                            }}
                                                        >
                                                            Revoke
                                                        </Button>
                                                    </>
                                                ) : null}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell colSpan={7} className="h-24 text-center">
                                        {t("NoResults")}
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
            </div>

            <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
                <DialogContent className="max-w-2xl max-h-[85vh] overflow-auto">
                    <DialogHeader>
                        <DialogTitle>Credential #{active?.id ?? "-"}</DialogTitle>
                    </DialogHeader>
                    {active ? (
                        <div className="space-y-3 text-sm">
                            <div className="rounded-md border bg-muted/20 p-3 space-y-1">
                                <div><span className="font-medium">provider</span>: {active.provider}</div>
                                <div><span className="font-medium">external_account_id</span>: {active.external_account_id}</div>
                                <div><span className="font-medium">email</span>: {active.email || "-"}</div>
                                <div><span className="font-medium">display_name</span>: {active.display_name || "-"}</div>
                                <div><span className="font-medium">scopes</span>: {active.scopes || "-"}</div>
                                <div><span className="font-medium">expires_at</span>: {fmtIso(active.expires_at)}</div>
                                <div><span className="font-medium">last_refreshed_at</span>: {fmtIso(active.last_refreshed_at)}</div>
                                <div><span className="font-medium">revoked</span>: {String(active.revoked)}</div>
                                <div><span className="font-medium">revoke_reason</span>: {active.revoke_reason || "-"}</div>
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

            <Dialog open={revokeOpen} onOpenChange={setRevokeOpen}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Revoke</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-2">
                        <label className="text-sm font-medium">reason (optional)</label>
                        <Textarea value={revokeReason} onChange={(e) => setRevokeReason(e.target.value)} placeholder="..." />
                    </div>
                    <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
                        <DialogClose asChild>
                            <Button variant="secondary">{t("Close")}</Button>
                        </DialogClose>
                        <Button
                            variant="destructive"
                            disabled={!active}
                            onClick={async () => {
                                if (!active) return
                                try {
                                    await revokeOauth2Credential(active.id, revokeReason)
                                    toast(t("Success"))
                                    setRevokeOpen(false)
                                    await mutate()
                                } catch (e: any) {
                                    console.error(e)
                                    toast(t("Error"), { description: t("Results.UnExpectedError") })
                                }
                            }}
                        >
                            Revoke
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={grantsOpen} onOpenChange={setGrantsOpen}>
                <DialogContent className="max-w-2xl max-h-[85vh] overflow-auto">
                    <DialogHeader>
                        <DialogTitle>Grants (credential #{active?.id ?? "-"})</DialogTitle>
                    </DialogHeader>
                    {!active ? null : (
                        <div className="space-y-3">
                            <div className="rounded-md border p-3 space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    <div className="space-y-1">
                                        <label className="text-sm font-medium">grantee_type</label>
                                        <Select value={grantType} onValueChange={(v) => setGrantType(v as any)}>
                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="user">user</SelectItem>
                                                <SelectItem value="role">role</SelectItem>
                                                <SelectItem value="all">all</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-sm font-medium">grantee_id</label>
                                        {grantType === "all" ? (
                                            <Input value="0" disabled />
                                        ) : grantType === "user" ? (
                                            <Select value={grantId} onValueChange={setGrantId}>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select user" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {(users || []).map((u) => (
                                                        <SelectItem key={u.id} value={String(u.id)}>
                                                            {u.username} (#{u.id})
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        ) : (
                                            <Select value={grantId} onValueChange={setGrantId}>
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Select role" />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {roleOptions.map((r) => (
                                                        <SelectItem key={r} value={String(r)}>
                                                            role {r}
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        )}
                                    </div>
                                    <div className="space-y-1">
                                        <label className="text-sm font-medium">perm</label>
                                        <Select value={grantPerm} onValueChange={(v) => setGrantPerm(v as any)}>
                                            <SelectTrigger><SelectValue /></SelectTrigger>
                                            <SelectContent>
                                                <SelectItem value="use">use</SelectItem>
                                                <SelectItem value="manage">manage</SelectItem>
                                            </SelectContent>
                                        </Select>
                                    <div className="text-xs text-foreground/60">
                                        - <span className="font-medium">use</span>: user/role/all sẽ thấy trong “My credentials”
                                        <br />
                                        - <span className="font-medium">manage</span>: quyền quản trị (không tự xuất hiện trong “My credentials”)
                                    </div>
                                    </div>
                                </div>
                                <div className="flex gap-2 flex-wrap">
                                    <Button
                                        disabled={grantsLoading}
                                        onClick={async () => {
                                            try {
                                                const gid = grantType === "all" ? 0 : parseInt(grantId || "0")
                                            const body = {
                                                    grantee_type: grantType,
                                                    grantee_id: Number.isNaN(gid) ? 0 : gid,
                                                    perm: grantPerm,
                                            } as const
                                            await upsertOauth2CredentialGrant(active.id, body)
                                            // Convenience: manage usually implies use; keep UI intuitive.
                                            if (grantPerm === "manage") {
                                                await upsertOauth2CredentialGrant(active.id, { ...body, perm: "use" })
                                            }
                                                toast(t("Success"))
                                                await loadGrants(active.id)
                                            } catch (e: any) {
                                                console.error(e)
                                                toast(t("Error"), { description: t("Results.UnExpectedError") })
                                            }
                                        }}
                                    >
                                        Add / Upsert
                                    </Button>
                                    <Button variant="secondary" onClick={async () => loadGrants(active.id)}>
                                        Refresh
                                    </Button>
                                </div>
                            </div>

                            <div className="rounded-md border">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>ID</TableHead>
                                            <TableHead>type</TableHead>
                                            <TableHead>id</TableHead>
                                            <TableHead>perm</TableHead>
                                            <TableHead>created_at</TableHead>
                                            <TableHead>{t("Actions")}</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {grantsLoading ? (
                                            <TableRow>
                                                <TableCell colSpan={6} className="h-20 text-center">
                                                    {t("Loading")}...
                                                </TableCell>
                                            </TableRow>
                                        ) : grants.length ? (
                                            grants.map((g) => (
                                                <TableRow key={g.id}>
                                                    <TableCell className="text-xs">{g.id}</TableCell>
                                                    <TableCell className="text-xs">{g.grantee_type}</TableCell>
                                                    <TableCell className="text-xs">{g.grantee_id}</TableCell>
                                                    <TableCell className="text-xs">{g.perm}</TableCell>
                                                    <TableCell className="text-xs">{fmtIso(g.created_at)}</TableCell>
                                                    <TableCell className="text-xs">
                                                        <Button
                                                            size="sm"
                                                            variant="destructive"
                                                            onClick={async () => {
                                                                try {
                                                                    await deleteOauth2CredentialGrant(active.id, g.id)
                                                                    toast(t("Success"))
                                                                    await loadGrants(active.id)
                                                                } catch (e: any) {
                                                                    console.error(e)
                                                                    toast(t("Error"), { description: t("Results.UnExpectedError") })
                                                                }
                                                            }}
                                                        >
                                                            Delete
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        ) : (
                                            <TableRow>
                                                <TableCell colSpan={6} className="h-20 text-center">
                                                    {t("NoResults")}
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </TableBody>
                                </Table>
                            </div>
                        </div>
                    )}
                    <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
                        <DialogClose asChild>
                            <Button variant="secondary">{t("Close")}</Button>
                        </DialogClose>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    )
}

