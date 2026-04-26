import { swrFetcher } from "@/api/api"
import {
    createConfig,
    deleteConfigACL,
    deleteConfigs,
    getConfig,
    getConfigACL,
    putConfigACL,
    updateConfig,
} from "@/api/config"
import { ActionButtonGroup } from "@/components/action-button-group"
import { HeaderButtonGroup } from "@/components/header-button-group"
import { IdxTab } from "@/components/idx-tab"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogFooter,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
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
import { Switch } from "@/components/ui/switch"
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
import type { ConfigPermKey, ModelNodeConfig, ModelNodeConfigACL, ModelTemplate, ModelUser } from "@/types"
import { ColumnDef, flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { zodResolver } from "@hookform/resolvers/zod"
import { useTheme } from "next-themes"
import { useEffect, useMemo, useState } from "react"
import { useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import useSWR from "swr"
import { z } from "zod"

type DetectedVar = { key: string; scope: "node" | "config" | string }
function parseDetectedVars(jsonStr: unknown): DetectedVar[] {
    if (typeof jsonStr !== "string" || !jsonStr.trim()) return []
    try {
        const v = JSON.parse(jsonStr)
        if (!Array.isArray(v)) return []
        return v
            .filter((x) => x && typeof x === "object")
            .map((x: any) => ({
                key: typeof x.key === "string" ? x.key : "",
                scope: typeof x.scope === "string" ? x.scope : "",
            }))
            .filter((x) => x.key)
    } catch {
        return []
    }
}

const configUpsertSchema = z.object({
    name: z.string().min(1).max(128),
    template_id: z.number().int().positive(),
    enabled: z.boolean(),
    vars_override: z.record(z.string(), z.any()),
})

function ConfigUpsertDialog({
    mode,
    initial,
    onDone,
}: {
    mode: "create" | "edit"
    initial?: ModelNodeConfig
    onDone: () => Promise<void>
}) {
    const { t } = useTranslation()
    const [open, setOpen] = useState(false)
    const [loadingDetail, setLoadingDetail] = useState(false)
    const [detectedNodeKeys, setDetectedNodeKeys] = useState<string[]>([])
    const [varsNoPermission, setVarsNoPermission] = useState(false)

    const { data: templates } = useSWR<ModelTemplate[]>("/api/v1/templates", swrFetcher)

    const form = useForm<z.infer<typeof configUpsertSchema>>({
        resolver: zodResolver(configUpsertSchema),
        defaultValues: {
            name: initial?.name ?? "",
            template_id: initial?.template_id ?? 0,
            enabled: initial?.enabled ?? true,
            vars_override: initial?.vars_override ?? {},
        },
    })

    const templateId = form.watch("template_id")

    useEffect(() => {
        if (!open) return
        setVarsNoPermission(false)
        setDetectedNodeKeys([])
        form.reset({
            name: initial?.name ?? "",
            template_id: initial?.template_id ?? 0,
            enabled: initial?.enabled ?? true,
            vars_override: initial?.vars_override ?? {},
        })

        if (mode === "edit" && initial?.id) {
            setLoadingDetail(true)
            getConfig(initial.id)
                .then((cfg) => {
                    const detected = parseDetectedVars(cfg.detected_vars)
                    const nodeKeys = detected.filter((d) => d.scope === "node").map((d) => d.key)
                    setDetectedNodeKeys(nodeKeys)
                    const vo = (cfg.vars_override ?? {}) as Record<string, any>
                    if (cfg.vars_override === undefined || cfg.vars_override === null) {
                        setVarsNoPermission(true)
                    }
                    form.setValue("template_id", cfg.template_id, { shouldDirty: false })
                    form.setValue("enabled", !!cfg.enabled, { shouldDirty: false })
                    form.setValue("name", cfg.name, { shouldDirty: false })
                    form.setValue("vars_override", vo, { shouldDirty: false })
                })
                .catch((e) => {
                    console.error(e)
                    toast(t("Error"), { description: t("Results.UnExpectedError") })
                })
                .finally(() => setLoadingDetail(false))
        }
    }, [open, initial?.id])

    useEffect(() => {
        if (!open) return
        if (!templateId) return
        const tpl = (templates || []).find((x) => x.id === templateId)
        if (!tpl) return
        const detected = parseDetectedVars(tpl.detected_vars)
        const nodeKeys = detected.filter((d) => d.scope === "node").map((d) => d.key)
        setDetectedNodeKeys(nodeKeys)

        const cur = form.getValues("vars_override") || {}
        const next = { ...cur }
        for (const k of nodeKeys) {
            if (!(k in next)) next[k] = ""
        }
        form.setValue("vars_override", next, { shouldDirty: false })
    }, [open, templateId, templates])

    const onSubmit = async (values: z.infer<typeof configUpsertSchema>) => {
        if (varsNoPermission) {
            toast(t("Error"), { description: t("PermissionDenied") })
            return
        }
        // client-side ensure all node keys exist
        for (const k of detectedNodeKeys) {
            if (!(k in values.vars_override)) {
                toast(t("Error"), { description: `${t("MissingVar")}: ${k}` })
                return
            }
        }
        try {
            if (mode === "create") {
                await createConfig(values)
            } else {
                if (!initial?.id) throw new Error("Missing config id")
                await updateConfig(initial.id, values)
            }
        } catch (e) {
            console.error(e)
            toast(t("Error"), { description: t("Results.UnExpectedError") })
            return
        }
        setOpen(false)
        await onDone()
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                {mode === "create" ? (
                    <IconButton icon="plus" aria-label={t("Create")} />
                ) : (
                    <IconButton icon="edit" variant="outline" aria-label={t("Edit")} />
                )}
            </DialogTrigger>
            <DialogContent className="sm:max-w-3xl">
                <ScrollArea className="max-h-[calc(100dvh-5rem)] p-3">
                    <DialogHeader>
                        <DialogTitle>{mode === "create" ? t("Create") : t("Edit")}</DialogTitle>
                    </DialogHeader>

                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3 mt-4">
                        <div className="space-y-1">
                            <label className="text-sm font-medium">{t("Name")}</label>
                            <Input {...form.register("name")} />
                        </div>

                        <div className="space-y-1">
                            <label className="text-sm font-medium">{t("Template")}</label>
                            <Select
                                value={templateId ? templateId.toString() : ""}
                                onValueChange={(v) => form.setValue("template_id", parseInt(v), { shouldDirty: true })}
                                disabled={loadingDetail}
                            >
                                <SelectTrigger>
                                    <SelectValue placeholder={t("SelectTemplate")} />
                                </SelectTrigger>
                                <SelectContent>
                                    {(templates || []).map((tpl) => (
                                        <SelectItem key={tpl.id} value={tpl.id.toString()}>
                                            {tpl.name ?? `#${tpl.id}`} (#{tpl.id})
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        <div className="flex items-center gap-3">
                            <Switch
                                checked={form.watch("enabled")}
                                onCheckedChange={(v) => form.setValue("enabled", v, { shouldDirty: true })}
                            />
                            <span className="text-sm">{t("Enable")}</span>
                        </div>

                        <div className="rounded-md border p-3">
                            <div className="text-sm font-semibold mb-2">{t("VarsOverride")}</div>
                            {varsNoPermission ? (
                                <div className="text-sm text-foreground/60">{t("NoPermissionToViewVars")}</div>
                            ) : detectedNodeKeys.length ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {detectedNodeKeys.map((k) => (
                                        <div key={k} className="space-y-1">
                                            <label className="text-xs font-medium text-foreground/70">{k}</label>
                                            <Input
                                                value={(form.watch("vars_override")[k] ?? "") as any}
                                                onChange={(e) => {
                                                    const cur = form.getValues("vars_override") || {}
                                                    form.setValue(
                                                        "vars_override",
                                                        { ...cur, [k]: e.target.value },
                                                        { shouldDirty: true },
                                                    )
                                                }}
                                            />
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="text-sm text-foreground/60">{t("NoDetectedVars")}</div>
                            )}
                        </div>

                        <DialogFooter className="justify-end">
                            <DialogClose asChild>
                                <Button type="button" variant="secondary">
                                    {t("Close")}
                                </Button>
                            </DialogClose>
                            <Button type="submit" disabled={loadingDetail}>
                                {t("Confirm")}
                            </Button>
                        </DialogFooter>
                    </form>
                </ScrollArea>
            </DialogContent>
        </Dialog>
    )
}

const cfgPermMaskBits = {
    read_meta: 1,
    read_vars: 2,
    write: 4,
    delete: 8,
} as const

function cfgPermFromMask(mask: number | undefined | null): Record<ConfigPermKey, boolean> {
    const m = typeof mask === "number" ? mask : 0
    return {
        read_meta: (m & cfgPermMaskBits.read_meta) === cfgPermMaskBits.read_meta,
        read_vars: (m & cfgPermMaskBits.read_vars) === cfgPermMaskBits.read_vars,
        write: (m & cfgPermMaskBits.write) === cfgPermMaskBits.write,
        delete: (m & cfgPermMaskBits.delete) === cfgPermMaskBits.delete,
    }
}

function ConfigACLHeaderDialog({ configIds }: { configIds: number[] }) {
    const { t } = useTranslation()
    const { resolvedTheme } = useTheme()
    const [open, setOpen] = useState(false)
    const isSingle = configIds.length === 1
    const configId = isSingle ? configIds[0] : null

    const { data: users } = useSWR<ModelUser[]>(open ? "/api/v1/user" : null, swrFetcher)
    const { data: acl, mutate: mutateAcl, isLoading: aclLoading } = useSWR<ModelNodeConfigACL[]>(
        open && isSingle && configId ? `/api/v1/configs/${configId}/acl` : null,
        async () => getConfigACL(configId!),
    )

    const userMap = useMemo(() => {
        const m = new Map<number, string>()
        for (const u of users || []) m.set(u.id, u.username)
        return m
    }, [users])

    const [selectedUserId, setSelectedUserId] = useState<number | null>(null)
    const [perm, setPerm] = useState<Record<ConfigPermKey, boolean>>(cfgPermFromMask(1))
    const [permTouched, setPermTouched] = useState(false)
    const [loadingMultiAcl, setLoadingMultiAcl] = useState(false)
    const [multiUserPermByConfig, setMultiUserPermByConfig] = useState<
        Record<number, Record<ConfigPermKey, boolean> | null>
    >({})

    useEffect(() => {
        if (!open) return
        setSelectedUserId(null)
        setPerm(cfgPermFromMask(1))
        setPermTouched(false)
        setMultiUserPermByConfig({})
    }, [open, configIds.join(",")])

    useEffect(() => {
        if (!open) return
        if (!isSingle || !acl?.length || !selectedUserId) return
        const row = acl.find((a) => a.user_id === selectedUserId)
        if (!row) return
        setPerm(cfgPermFromMask(row.perm_mask))
        setPermTouched(false)
    }, [open, isSingle, acl, selectedUserId])

    useEffect(() => {
        if (!open) return
        if (isSingle) return
        if (!selectedUserId || configIds.length < 1) {
            setMultiUserPermByConfig({})
            return
        }
        let cancelled = false
        setLoadingMultiAcl(true)
        ;(async () => {
            try {
                const results = await Promise.all(
                    configIds.map(async (cid) => {
                        const list = await getConfigACL(cid)
                        const row = list.find((a) => a.user_id === selectedUserId) || null
                        return [cid, row ? cfgPermFromMask(row.perm_mask) : null] as const
                    }),
                )
                if (cancelled) return
                const map: Record<number, Record<ConfigPermKey, boolean> | null> = {}
                for (const [cid, p] of results) map[cid] = p
                setMultiUserPermByConfig(map)
            } catch (e) {
                console.error(e)
                if (!cancelled) toast(t("Error"), { description: t("Results.UnExpectedError") })
            } finally {
                if (!cancelled) setLoadingMultiAcl(false)
            }
        })()
        return () => {
            cancelled = true
        }
    }, [open, isSingle, selectedUserId, configIds.join(",")])

    const multiTriState = useMemo(() => {
        if (isSingle) return null
        if (!selectedUserId || configIds.length < 1) return null
        const vals = Object.values(multiUserPermByConfig)
        if (!vals.length) return null
        const keys: ConfigPermKey[] = ["read_meta", "read_vars", "write", "delete"]
        const out: Record<ConfigPermKey, boolean | "indeterminate"> = {
            read_meta: false,
            read_vars: false,
            write: false,
            delete: false,
        }
        for (const k of keys) {
            const enabled = vals.map((p) => (p ? !!p[k] : false))
            const any = enabled.some(Boolean)
            const all = enabled.every(Boolean)
            out[k] = all ? true : any ? "indeterminate" : false
        }
        return out
    }, [isSingle, selectedUserId, configIds.length, multiUserPermByConfig])

    useEffect(() => {
        if (!open) return
        if (isSingle) return
        if (!multiTriState) return
        setPerm({
            read_meta: multiTriState.read_meta === true,
            read_vars: multiTriState.read_vars === true,
            write: multiTriState.write === true,
            delete: multiTriState.delete === true,
        })
        setPermTouched(false)
    }, [open, isSingle, multiTriState])

    const refreshMultiAcl = async () => {
        if (isSingle) return
        if (!open) return
        if (!selectedUserId || configIds.length < 1) return
        setLoadingMultiAcl(true)
        try {
            const results = await Promise.all(
                configIds.map(async (cid) => {
                    const list = await getConfigACL(cid)
                    const row = list.find((a) => a.user_id === selectedUserId) || null
                    return [cid, row ? cfgPermFromMask(row.perm_mask) : null] as const
                }),
            )
            const map: Record<number, Record<ConfigPermKey, boolean> | null> = {}
            for (const [cid, p] of results) map[cid] = p
            setMultiUserPermByConfig(map)
        } catch (e) {
            console.error(e)
            toast(t("Error"), { description: t("Results.UnExpectedError") })
        } finally {
            setLoadingMultiAcl(false)
        }
    }

    const apply = async () => {
        if (!selectedUserId || configIds.length < 1) return
        try {
            for (const cid of configIds) {
                await putConfigACL(cid, selectedUserId, {
                    read_meta: perm.read_meta,
                    read_vars: perm.read_vars,
                    write: perm.write,
                    delete: perm.delete,
                })
            }
            toast(t("Done"))
            if (isSingle) {
                await mutateAcl()
            } else {
                setMultiUserPermByConfig((prev) => {
                    const next = { ...prev }
                    for (const cid of configIds) next[cid] = { ...perm }
                    return next
                })
                await refreshMultiAcl()
            }
        } catch (e) {
            console.error(e)
            toast(t("Error"), { description: t("Results.UnExpectedError") })
        }
    }

    const revoke = async (uid: number) => {
        if (!configId) return
        try {
            await deleteConfigACL(configId, uid)
            toast(t("Done"))
            await mutateAcl()
        } catch (e) {
            console.error(e)
            toast(t("Error"), { description: t("Results.UnExpectedError") })
        }
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <IconButton
                    icon="cog"
                    aria-label={t("ACL")}
                    disabled={configIds.length < 1}
                    variant="default"
                    className={[
                        "disabled:opacity-100",
                        resolvedTheme === "dark"
                            ? "bg-white text-black hover:bg-white/90"
                            : "bg-black text-white hover:bg-black/90",
                    ].join(" ")}
                />
            </DialogTrigger>
            <DialogContent className="w-[calc(100vw-2rem)] max-w-[calc(100vw-2rem)] sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle>{t("ACL")}</DialogTitle>
                </DialogHeader>

                <ScrollArea className="max-h-[calc(100dvh-12rem)] pr-2">
                    <div className="space-y-4">
                        <div className="text-xs text-foreground/60">
                            {t("Configs")}: {configIds.join(", ") || "-"}
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-end">
                            <div className="w-full sm:w-72">
                                <div className="text-sm font-medium mb-1">{t("User")}</div>
                                <Select
                                    onValueChange={(v) => setSelectedUserId(parseInt(v))}
                                    value={selectedUserId?.toString() ?? ""}
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder={t("SelectUser")} />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {(users || []).map((u) => (
                                            <SelectItem key={u.id} value={u.id.toString()}>
                                                {u.username} (#{u.id})
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="flex flex-wrap gap-4">
                                {(["read_meta", "read_vars", "write", "delete"] as ConfigPermKey[]).map((k) => (
                                    <label key={k} className="flex items-center gap-2 text-sm">
                                        <Checkbox
                                            checked={!multiTriState || permTouched ? perm[k] : multiTriState[k]}
                                            onCheckedChange={(v) =>
                                                (setPermTouched(true),
                                                setPerm((p) => ({
                                                    ...p,
                                                    [k]: v === "indeterminate" ? true : !!v,
                                                })))
                                            }
                                        />
                                        {k}
                                    </label>
                                ))}
                            </div>
                        </div>

                        {/* Single config: show ACL list (desktop table + simple mobile list) */}
                        {isSingle && (
                            <>
                                <div className="rounded-md border sm:hidden">
                                    <div className="grid grid-cols-3 gap-3 px-3 py-2 text-xs font-medium text-foreground/60 border-b">
                                        <div>{t("User")}</div>
                                        <div>perm_mask</div>
                                        <div>perms</div>
                                    </div>
                                    {aclLoading ? (
                                        <div className="px-3 py-6 text-center text-sm">{t("Loading")}...</div>
                                    ) : acl?.length ? (
                                        <div className="px-3">
                                            {acl.map((a) => {
                                                const p = cfgPermFromMask(a.perm_mask)
                                                return (
                                                    <div
                                                        key={`${a.user_id}-${a.config_id}`}
                                                        className="grid grid-cols-3 gap-3 py-3 border-b last:border-b-0 text-sm"
                                                    >
                                                        <div className="font-medium">
                                                            {userMap.get(a.user_id) ?? `#${a.user_id}`}
                                                        </div>
                                                        <div className="text-xs">{a.perm_mask ?? ""}</div>
                                                        <div className="space-y-1 text-xs">
                                                            {(["read_meta", "read_vars", "write", "delete"] as ConfigPermKey[]).map((k) => (
                                                                <div key={k} className="flex items-center justify-between gap-2">
                                                                    <span className="text-foreground/60">{k}</span>
                                                                    <span>{p[k] ? "✓" : ""}</span>
                                                                </div>
                                                            ))}
                                                            <div className="pt-2">
                                                                <Button
                                                                    variant="secondary"
                                                                    size="sm"
                                                                    className="w-full"
                                                                    onClick={() => revoke(a.user_id)}
                                                                >
                                                                    {t("Delete")}
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    ) : (
                                        <div className="px-3 py-6 text-center text-sm">{t("NoResults")}</div>
                                    )}
                                </div>

                                <div className="rounded-md border overflow-x-auto hidden sm:block">
                                    <Table className="min-w-[720px]">
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead className="text-sm">{t("User")}</TableHead>
                                                <TableHead className="text-sm">perm_mask</TableHead>
                                                <TableHead className="text-sm">read_meta</TableHead>
                                                <TableHead className="text-sm">read_vars</TableHead>
                                                <TableHead className="text-sm">write</TableHead>
                                                <TableHead className="text-sm">delete</TableHead>
                                                <TableHead className="text-sm">{t("Actions")}</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {aclLoading ? (
                                                <TableRow>
                                                    <TableCell colSpan={7} className="h-16 text-center">
                                                        {t("Loading")}...
                                                    </TableCell>
                                                </TableRow>
                                            ) : acl?.length ? (
                                                acl.map((a) => {
                                                    const p = cfgPermFromMask(a.perm_mask)
                                                    return (
                                                        <TableRow key={`${a.user_id}-${a.config_id}`}>
                                                            <TableCell className="text-xsm">
                                                                {userMap.get(a.user_id) ?? `#${a.user_id}`}
                                                            </TableCell>
                                                            <TableCell className="text-xsm">{a.perm_mask ?? ""}</TableCell>
                                                            <TableCell className="text-xsm">{p.read_meta ? "✓" : ""}</TableCell>
                                                            <TableCell className="text-xsm">{p.read_vars ? "✓" : ""}</TableCell>
                                                            <TableCell className="text-xsm">{p.write ? "✓" : ""}</TableCell>
                                                            <TableCell className="text-xsm">{p.delete ? "✓" : ""}</TableCell>
                                                            <TableCell className="text-xsm">
                                                                <Button variant="secondary" size="sm" onClick={() => revoke(a.user_id)}>
                                                                    {t("Delete")}
                                                                </Button>
                                                            </TableCell>
                                                        </TableRow>
                                                    )
                                                })
                                            ) : (
                                                <TableRow>
                                                    <TableCell colSpan={7} className="h-16 text-center">
                                                        {t("NoResults")}
                                                    </TableCell>
                                                </TableRow>
                                            )}
                                        </TableBody>
                                    </Table>
                                </div>
                            </>
                        )}

                        {/* Multi configs: mobile vertical 3-col and desktop table */}
                        {!isSingle && selectedUserId && (
                            <>
                                <div className="rounded-md border sm:hidden">
                                    <div className="grid grid-cols-3 gap-3 px-3 py-2 text-xs font-medium text-foreground/60 border-b">
                                        <div>config_id</div>
                                        <div>read</div>
                                        <div>write/delete</div>
                                    </div>
                                    {loadingMultiAcl ? (
                                        <div className="px-3 py-6 text-center text-sm">{t("Loading")}...</div>
                                    ) : configIds.length ? (
                                        <div className="px-3">
                                            {configIds.map((cid) => {
                                                const p = multiUserPermByConfig[cid]
                                                return (
                                                    <div key={cid} className="grid grid-cols-3 gap-3 py-3 border-b last:border-b-0 text-sm">
                                                        <div className="font-medium">{cid}</div>
                                                        <div className="space-y-1 text-xs">
                                                            <div className="flex items-center justify-between gap-2">
                                                                <span className="text-foreground/60">read_meta</span>
                                                                <span>{p?.read_meta ? "✓" : ""}</span>
                                                            </div>
                                                            <div className="flex items-center justify-between gap-2">
                                                                <span className="text-foreground/60">read_vars</span>
                                                                <span>{p?.read_vars ? "✓" : ""}</span>
                                                            </div>
                                                        </div>
                                                        <div className="space-y-1 text-xs">
                                                            <div className="flex items-center justify-between gap-2">
                                                                <span className="text-foreground/60">write</span>
                                                                <span>{p?.write ? "✓" : ""}</span>
                                                            </div>
                                                            <div className="flex items-center justify-between gap-2">
                                                                <span className="text-foreground/60">delete</span>
                                                                <span>{p?.delete ? "✓" : ""}</span>
                                                            </div>
                                                        </div>
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    ) : (
                                        <div className="px-3 py-6 text-center text-sm">{t("NoResults")}</div>
                                    )}
                                </div>

                                <div className="rounded-md border overflow-x-auto hidden sm:block">
                                    <Table className="min-w-[560px]">
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead className="text-sm">config_id</TableHead>
                                                <TableHead className="text-sm">read_meta</TableHead>
                                                <TableHead className="text-sm">read_vars</TableHead>
                                                <TableHead className="text-sm">write</TableHead>
                                                <TableHead className="text-sm">delete</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {loadingMultiAcl ? (
                                                <TableRow>
                                                    <TableCell colSpan={5} className="h-16 text-center">
                                                        {t("Loading")}...
                                                    </TableCell>
                                                </TableRow>
                                            ) : configIds.length ? (
                                                configIds.map((cid) => {
                                                    const p = multiUserPermByConfig[cid]
                                                    return (
                                                        <TableRow key={cid}>
                                                            <TableCell className="text-xsm">{cid}</TableCell>
                                                            <TableCell className="text-xsm">{p?.read_meta ? "✓" : ""}</TableCell>
                                                            <TableCell className="text-xsm">{p?.read_vars ? "✓" : ""}</TableCell>
                                                            <TableCell className="text-xsm">{p?.write ? "✓" : ""}</TableCell>
                                                            <TableCell className="text-xsm">{p?.delete ? "✓" : ""}</TableCell>
                                                        </TableRow>
                                                    )
                                                })
                                            ) : (
                                                <TableRow>
                                                    <TableCell colSpan={5} className="h-16 text-center">
                                                        {t("NoResults")}
                                                    </TableCell>
                                                </TableRow>
                                            )}
                                        </TableBody>
                                    </Table>
                                </div>
                            </>
                        )}
                    </div>
                </ScrollArea>

                <DialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
                    <DialogClose asChild>
                        <Button type="button" variant="secondary" className="w-full sm:w-auto">
                            {t("Close")}
                        </Button>
                    </DialogClose>
                    <Button className="w-full sm:w-auto" onClick={apply} disabled={!selectedUserId || configIds.length < 1 || loadingMultiAcl}>
                        {t("Confirm")}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export default function IdxConfigsPage() {
    const { t } = useTranslation()
    const { profile } = useAuth()
    const isAdmin = (profile?.role ?? 1) === 0
    const isLoggedIn = !!profile

    const { data, mutate, error, isLoading } = useSWR<ModelNodeConfig[]>(
        "/api/v1/configs",
        swrFetcher,
        { revalidateOnFocus: false, revalidateOnReconnect: false },
    )
    const { data: templates } = useSWR<ModelTemplate[]>("/api/v1/templates", swrFetcher)

    useEffect(() => {
        if (!error) return
        toast(t("Error"), {
            description: t("Results.ErrorFetchingResource", { error: error.message }),
        })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [error])

    const templateNameById = useMemo(() => {
        const m = new Map<number, string>()
        for (const tpl of templates || []) m.set(tpl.id, tpl.name ?? `#${tpl.id}`)
        return m
    }, [templates])

    const columns: ColumnDef<ModelNodeConfig>[] = [
        {
            id: "select",
            header: ({ table }) => (
                <Checkbox
                    checked={
                        table.getIsAllPageRowsSelected() ||
                        (table.getIsSomePageRowsSelected() && "indeterminate")
                    }
                    onCheckedChange={(value) => table.toggleAllPageRowsSelected(!!value)}
                    aria-label="Select all"
                />
            ),
            cell: ({ row }) => (
                <Checkbox
                    checked={row.getIsSelected()}
                    onCheckedChange={(value) => row.toggleSelected(!!value)}
                    aria-label="Select row"
                />
            ),
            enableSorting: false,
            enableHiding: false,
        },
        { header: "ID", accessorKey: "id", accessorFn: (r) => r.id },
        {
            header: t("Name"),
            accessorKey: "name",
            accessorFn: (r) => r.name,
            cell: ({ row }) => <div className="max-w-48 whitespace-normal break-words">{row.original.name}</div>,
        },
        {
            header: t("Template"),
            accessorKey: "template_id",
            accessorFn: (r) => r.template_id,
            cell: ({ row }) => (
                <div className="max-w-48 whitespace-normal break-words">
                    {templateNameById.get(row.original.template_id) ?? `#${row.original.template_id}`} (
                    #{row.original.template_id})
                </div>
            ),
        },
        {
            header: t("Enable"),
            accessorKey: "enabled",
            accessorFn: (r) => r.enabled,
            cell: ({ row }) => (row.original.enabled ? "✓" : ""),
        },
        {
            header: t("UpdatedAt"),
            accessorKey: "updated_at",
            accessorFn: (r) => r.updated_at ?? r.created_at ?? "",
            cell: ({ row }) => {
                const v = row.original.updated_at ?? row.original.created_at
                const d = typeof v === "number" ? new Date(v * 1000) : v ? new Date(v) : null
                return <div className="text-xs text-foreground/70">{d ? d.toLocaleString() : ""}</div>
            },
        },
        {
            id: "actions",
            header: t("Actions"),
            cell: ({ row }) => {
                const cfg = row.original
                return (
                    <ActionButtonGroup
                        className="flex gap-2"
                        delete={{ fn: deleteConfigs, id: cfg.id, mutate }}
                    >
                        <>
                            {isLoggedIn && (
                                <ConfigUpsertDialog
                                    mode="edit"
                                    initial={cfg}
                                    onDone={async () => {
                                        await mutate()
                                    }}
                                />
                            )}
                        </>
                    </ActionButtonGroup>
                )
            },
        },
    ]

    const dataCache = useMemo(() => data ?? [], [data])
    const table = useReactTable({ data: dataCache, columns, getCoreRowModel: getCoreRowModel() })
    const selectedRows = table.getSelectedRowModel().rows
    const selectedConfigIds = selectedRows.map((r) => r.original.id)

    return (
        <div className="px-3">
            <div className="flex mt-6 mb-4 items-center gap-2">
                <div className="flex-1 min-w-0">
                    <IdxTab />
                </div>
                <HeaderButtonGroup
                    className="flex ml-auto self-end sm:self-auto gap-2 flex-wrap shrink-0"
                    delete={{
                        fn: deleteConfigs,
                        id: selectedRows.map((r) => r.original.id),
                        mutate,
                    }}
                >
                    {isAdmin && (
                        <ConfigUpsertDialog
                            mode="create"
                            onDone={async () => {
                                await mutate()
                            }}
                        />
                    )}
                    {isAdmin && <ConfigACLHeaderDialog configIds={selectedConfigIds} />}
                    <IconButton
                        icon="update"
                        onClick={async () => {
                            await mutate()
                        }}
                        aria-label={t("Refresh")}
                    />
                </HeaderButtonGroup>
            </div>

            <Table>
                <TableHeader>
                    {table.getHeaderGroups().map((hg) => (
                        <TableRow key={hg.id}>
                            {hg.headers.map((header) => (
                                <TableHead key={header.id} className="text-sm">
                                    {header.isPlaceholder
                                        ? null
                                        : flexRender(header.column.columnDef.header, header.getContext())}
                                </TableHead>
                            ))}
                        </TableRow>
                    ))}
                </TableHeader>
                <TableBody>
                    {isLoading ? (
                        <TableRow>
                            <TableCell colSpan={columns.length} className="h-24 text-center">
                                {t("Loading")}...
                            </TableCell>
                        </TableRow>
                    ) : table.getRowModel().rows?.length ? (
                        table.getRowModel().rows.map((row) => (
                            <TableRow key={row.id} data-state={row.getIsSelected() && "selected"}>
                                {row.getVisibleCells().map((cell) => (
                                    <TableCell key={cell.id} className="text-xsm">
                                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                    </TableCell>
                                ))}
                            </TableRow>
                        ))
                    ) : (
                        <TableRow>
                            <TableCell colSpan={columns.length} className="h-24 text-center">
                                {t("NoResults")}
                            </TableCell>
                        </TableRow>
                    )}
                </TableBody>
            </Table>
        </div>
    )
}

