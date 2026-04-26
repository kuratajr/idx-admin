import { swrFetcher } from "@/api/api"
import {
    createTemplate,
    deleteTemplate,
    deleteTemplates,
    deleteTemplateACL,
    getTemplateACL,
    getTemplateRaw,
    putTemplateACL,
    updateTemplate,
} from "@/api/template"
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
import { copyToClipboard } from "@/lib/utils"
import type { ModelTemplate, ModelTemplateACL, ModelUser, TemplatePermKey } from "@/types"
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

const permMaskBits = {
    read_meta: 1,
    read_raw: 2,
    write: 4,
    delete: 8,
} as const

function permFromMask(mask: number | undefined | null): Record<TemplatePermKey, boolean> {
    const m = typeof mask === "number" ? mask : 0
    return {
        read_meta: (m & permMaskBits.read_meta) === permMaskBits.read_meta,
        read_raw: (m & permMaskBits.read_raw) === permMaskBits.read_raw,
        write: (m & permMaskBits.write) === permMaskBits.write,
        delete: (m & permMaskBits.delete) === permMaskBits.delete,
    }
}

const templateTypes = [
    "script",
    "agent_install",
    "agent_config",
    "yaml",
    "json",
    "text",
] as const

const templateUpsertSchema = z.object({
    name: z.string().min(1),
    type: z.string().min(1).max(64),
    content_raw: z.string().optional(),
})

function TemplateACLHeaderDialog({ templateIds }: { templateIds: number[] }) {
    const { t } = useTranslation()
    const { resolvedTheme } = useTheme()
    const [open, setOpen] = useState(false)
    const isSingle = templateIds.length === 1
    const templateId = isSingle ? templateIds[0] : null

    const { data: users } = useSWR<ModelUser[]>(open ? "/api/v1/user" : null, swrFetcher)
    const { data: acl, mutate: mutateAcl, isLoading: aclLoading } = useSWR<ModelTemplateACL[]>(
        open && isSingle && templateId ? `/api/v1/templates/${templateId}/acl` : null,
        async () => getTemplateACL(templateId!) as Promise<ModelTemplateACL[]>,
    )

    const userMap = useMemo(() => {
        const m = new Map<number, string>()
        for (const u of users || []) m.set(u.id, u.username)
        return m
    }, [users])

    const [selectedUserId, setSelectedUserId] = useState<number | null>(null)
    const [perm, setPerm] = useState<Record<TemplatePermKey, boolean>>(permFromMask(1))
    const [permTouched, setPermTouched] = useState(false)
    const [loadingMultiAcl, setLoadingMultiAcl] = useState(false)
    const [multiUserPermByTemplate, setMultiUserPermByTemplate] = useState<
        Record<number, Record<TemplatePermKey, boolean> | null>
    >({})

    useEffect(() => {
        if (!open) return
        setSelectedUserId(null)
        setPerm(permFromMask(1))
        setPermTouched(false)
        setMultiUserPermByTemplate({})
    }, [open, templateIds.join(",")])

    useEffect(() => {
        if (!open) return
        if (!isSingle || !acl?.length || !selectedUserId) return
        const row = acl.find((a) => a.user_id === selectedUserId)
        if (!row) return
        setPerm(permFromMask(row.perm_mask))
        setPermTouched(false)
    }, [open, isSingle, acl, selectedUserId])

    useEffect(() => {
        if (!open) return
        if (isSingle) return
        if (!selectedUserId || templateIds.length < 1) {
            setMultiUserPermByTemplate({})
            return
        }

        let cancelled = false
        setLoadingMultiAcl(true)
        ;(async () => {
            try {
                const results = await Promise.all(
                    templateIds.map(async (tid) => {
                        const list = (await getTemplateACL(tid)) as ModelTemplateACL[]
                        const row = list.find((a) => a.user_id === selectedUserId) || null
                        return [tid, row ? permFromMask(row.perm_mask) : null] as const
                    }),
                )
                if (cancelled) return
                const map: Record<number, Record<TemplatePermKey, boolean> | null> = {}
                for (const [tid, p] of results) map[tid] = p
                setMultiUserPermByTemplate(map)

                // set checkbox state to reflect current perms across selection:
                // - checked if all templates have it
                // - unchecked if none templates have it
                // - keep `perm` as-is for indeterminate UI computed separately
                // (user can override by toggling checkboxes)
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
    }, [open, isSingle, selectedUserId, templateIds.join(",")])

    const refreshMultiAcl = async () => {
        if (isSingle) return
        if (!open) return
        if (!selectedUserId || templateIds.length < 1) return

        setLoadingMultiAcl(true)
        try {
            const results = await Promise.all(
                templateIds.map(async (tid) => {
                    const list = (await getTemplateACL(tid)) as ModelTemplateACL[]
                    const row = list.find((a) => a.user_id === selectedUserId) || null
                    return [tid, row ? permFromMask(row.perm_mask) : null] as const
                }),
            )
            const map: Record<number, Record<TemplatePermKey, boolean> | null> = {}
            for (const [tid, p] of results) map[tid] = p
            setMultiUserPermByTemplate(map)
        } catch (e) {
            console.error(e)
            toast(t("Error"), { description: t("Results.UnExpectedError") })
        } finally {
            setLoadingMultiAcl(false)
        }
    }

    const multiTriState = useMemo(() => {
        if (isSingle) return null
        if (!selectedUserId || templateIds.length < 1) return null
        const vals = Object.values(multiUserPermByTemplate)
        if (!vals.length) return null

        const keys: TemplatePermKey[] = ["read_meta", "read_raw", "write", "delete"]
        const out: Record<TemplatePermKey, boolean | "indeterminate"> = {
            read_meta: false,
            read_raw: false,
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
    }, [isSingle, selectedUserId, templateIds.length, multiUserPermByTemplate])

    useEffect(() => {
        if (!open) return
        if (isSingle) return
        if (!multiTriState) return
        // sync the actual payload state so Confirm matches what user sees initially:
        // indeterminate is treated as false until user explicitly toggles.
        setPerm((p) => ({
            ...p,
            read_meta: multiTriState.read_meta === true,
            read_raw: multiTriState.read_raw === true,
            write: multiTriState.write === true,
            delete: multiTriState.delete === true,
        }))
        setPermTouched(false)
    }, [open, isSingle, multiTriState])

    const apply = async () => {
        if (!selectedUserId || templateIds.length < 1) return
        try {
            for (const tid of templateIds) {
                await putTemplateACL(tid, selectedUserId, {
                    read_meta: perm.read_meta,
                    read_raw: perm.read_raw,
                    write: perm.write,
                    delete: perm.delete,
                })
            }
            toast(t("Done"))
            if (isSingle) {
                await mutateAcl()
            } else {
                // optimistic update then confirm by reloading from server
                setMultiUserPermByTemplate((prev) => {
                    const next = { ...prev }
                    for (const tid of templateIds) {
                        next[tid] = { ...perm }
                    }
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
        if (!templateId) return
        try {
            await deleteTemplateACL(templateId, uid)
            toast(t("Done"))
            await mutateAcl()
        } catch (e) {
            console.error(e)
            toast(t("Error"), { description: t("Results.UnExpectedError") })
        }
    }

    const MobilePermRow = ({
        templateId,
        perm,
    }: {
        templateId: number
        perm: Record<TemplatePermKey, boolean> | null | undefined
    }) => {
        return (
            <div className="grid grid-cols-3 gap-3 py-3 border-b last:border-b-0 text-sm">
                <div className="font-medium">{templateId}</div>
                <div className="space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-foreground/60">read_meta</span>
                        <span>{perm?.read_meta ? "✓" : ""}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-foreground/60">read_raw</span>
                        <span>{perm?.read_raw ? "✓" : ""}</span>
                    </div>
                </div>
                <div className="space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-foreground/60">write</span>
                        <span>{perm?.write ? "✓" : ""}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-foreground/60">delete</span>
                        <span>{perm?.delete ? "✓" : ""}</span>
                    </div>
                </div>
            </div>
        )
    }

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <IconButton
                    icon="cog"
                    aria-label={t("ACL")}
                    disabled={templateIds.length < 1}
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
                        {t("Templates")}: {templateIds.join(", ") || "-"}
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
                            {(["read_meta", "read_raw", "write", "delete"] as TemplatePermKey[]).map((k) => (
                                <label key={k} className="flex items-center gap-2 text-sm">
                                    <Checkbox
                                        checked={
                                            !multiTriState || permTouched ? perm[k] : multiTriState[k]
                                        }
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

                    {isSingle && (
                        <>
                            {/* Mobile (xs): vertical 3-column layout per user */}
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
                                            const p = permFromMask(a.perm_mask)
                                            return (
                                                <div
                                                    key={`${a.user_id}-${a.template_id}`}
                                                    className="grid grid-cols-3 gap-3 py-3 border-b last:border-b-0 text-sm"
                                                >
                                                    <div className="font-medium">
                                                        {userMap.get(a.user_id) ?? `#${a.user_id}`}
                                                    </div>
                                                    <div className="text-xs">{a.perm_mask ?? ""}</div>
                                                    <div className="space-y-1 text-xs">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="text-foreground/60">read_meta</span>
                                                            <span>{p.read_meta ? "✓" : ""}</span>
                                                        </div>
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="text-foreground/60">read_raw</span>
                                                            <span>{p.read_raw ? "✓" : ""}</span>
                                                        </div>
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="text-foreground/60">write</span>
                                                            <span>{p.write ? "✓" : ""}</span>
                                                        </div>
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="text-foreground/60">delete</span>
                                                            <span>{p.delete ? "✓" : ""}</span>
                                                        </div>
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

                            {/* Desktop/tablet (sm+): keep table */}
                            <div className="rounded-md border overflow-x-auto hidden sm:block">
                                <Table className="min-w-[720px]">
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="text-sm">{t("User")}</TableHead>
                                            <TableHead className="text-sm">perm_mask</TableHead>
                                            <TableHead className="text-sm">read_meta</TableHead>
                                            <TableHead className="text-sm">read_raw</TableHead>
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
                                                const p = permFromMask(a.perm_mask)
                                                return (
                                                    <TableRow key={`${a.user_id}-${a.template_id}`}>
                                                        <TableCell className="text-xsm">
                                                            {userMap.get(a.user_id) ?? `#${a.user_id}`}
                                                        </TableCell>
                                                        <TableCell className="text-xsm">{a.perm_mask ?? ""}</TableCell>
                                                        <TableCell className="text-xsm">
                                                            {p.read_meta ? "✓" : ""}
                                                        </TableCell>
                                                        <TableCell className="text-xsm">
                                                            {p.read_raw ? "✓" : ""}
                                                        </TableCell>
                                                        <TableCell className="text-xsm">
                                                            {p.write ? "✓" : ""}
                                                        </TableCell>
                                                        <TableCell className="text-xsm">
                                                            {p.delete ? "✓" : ""}
                                                        </TableCell>
                                                        <TableCell className="text-xsm">
                                                            <Button
                                                                variant="secondary"
                                                                size="sm"
                                                                onClick={() => revoke(a.user_id)}
                                                            >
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

                    {!isSingle && selectedUserId && (
                        <>
                            {/* Mobile (xs): vertical 3-column layout */}
                            <div className="rounded-md border sm:hidden">
                                <div className="grid grid-cols-3 gap-3 px-3 py-2 text-xs font-medium text-foreground/60 border-b">
                                    <div>template_id</div>
                                    <div>read</div>
                                    <div>write/delete</div>
                                </div>
                                {loadingMultiAcl ? (
                                    <div className="px-3 py-6 text-center text-sm">{t("Loading")}...</div>
                                ) : templateIds.length ? (
                                    <div className="px-3">
                                        {templateIds.map((tid) => (
                                            <MobilePermRow
                                                key={tid}
                                                templateId={tid}
                                                perm={multiUserPermByTemplate[tid]}
                                            />
                                        ))}
                                    </div>
                                ) : (
                                    <div className="px-3 py-6 text-center text-sm">{t("NoResults")}</div>
                                )}
                            </div>

                            {/* Desktop/tablet (sm+): keep table */}
                            <div className="rounded-md border overflow-x-auto hidden sm:block">
                                <Table className="min-w-[560px]">
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead className="text-sm">template_id</TableHead>
                                            <TableHead className="text-sm">read_meta</TableHead>
                                            <TableHead className="text-sm">read_raw</TableHead>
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
                                        ) : templateIds.length ? (
                                            templateIds.map((tid) => {
                                                const p = multiUserPermByTemplate[tid]
                                                return (
                                                    <TableRow key={tid}>
                                                        <TableCell className="text-xsm">{tid}</TableCell>
                                                        <TableCell className="text-xsm">
                                                            {p?.read_meta ? "✓" : ""}
                                                        </TableCell>
                                                        <TableCell className="text-xsm">
                                                            {p?.read_raw ? "✓" : ""}
                                                        </TableCell>
                                                        <TableCell className="text-xsm">
                                                            {p?.write ? "✓" : ""}
                                                        </TableCell>
                                                        <TableCell className="text-xsm">
                                                            {p?.delete ? "✓" : ""}
                                                        </TableCell>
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
                    <Button
                        className="w-full sm:w-auto"
                        onClick={apply}
                        disabled={!selectedUserId || templateIds.length < 1 || loadingMultiAcl}
                    >
                        {t("Confirm")}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

function TemplateUpsertDialog({
    mode,
    initial,
    onDone,
}: {
    mode: "create" | "edit"
    initial?: ModelTemplate
    onDone: () => Promise<void>
}) {
    const { t } = useTranslation()
    const [open, setOpen] = useState(false)
    const [loadingRaw, setLoadingRaw] = useState(false)

    const form = useForm<z.infer<typeof templateUpsertSchema>>({
        resolver: zodResolver(templateUpsertSchema),
        defaultValues: {
            name: initial?.name ?? initial?.title ?? "",
            type: typeof initial?.type === "string" ? initial?.type : "script",
            content_raw: typeof initial?.content_raw === "string" ? initial?.content_raw : "",
        },
    })

    useEffect(() => {
        if (!open) return
        const next = {
            name: initial?.name ?? initial?.title ?? "",
            type: typeof initial?.type === "string" ? initial?.type : "script",
            content_raw: typeof initial?.content_raw === "string" ? initial?.content_raw : "",
        }
        form.reset(next)

        if (mode === "edit" && initial?.id) {
            // listTemplates returns meta only; fetch raw body for edit
            setLoadingRaw(true)
            getTemplateRaw(initial.id)
                .then((raw) => {
                    form.setValue("content_raw", raw, { shouldDirty: false })
                })
                .catch((e) => {
                    console.error(e)
                    toast(t("Error"), { description: t("Results.UnExpectedError") })
                })
                .finally(() => setLoadingRaw(false))
        }
    }, [open, initial?.id])

    const onSubmit = async (values: z.infer<typeof templateUpsertSchema>) => {
        try {
            if (mode === "create") {
                await createTemplate(values)
            } else {
                if (!initial?.id) throw new Error("Missing template id")
                await updateTemplate(initial.id, values)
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
            <DialogContent className="sm:max-w-2xl">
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
                            <label className="text-sm font-medium">{t("Type")}</label>
                            <Select
                                value={form.watch("type") || "script"}
                                onValueChange={(v) => form.setValue("type", v, { shouldDirty: true })}
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {templateTypes.map((tt) => (
                                        <SelectItem key={tt} value={tt}>
                                            {tt}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-1">
                            <label className="text-sm font-medium">{t("Content")}</label>
                            <Textarea rows={14} {...form.register("content_raw")} />
                            {loadingRaw && (
                                <div className="text-xs text-foreground/60">{t("Loading")}...</div>
                            )}
                        </div>
                        <DialogFooter className="justify-end">
                            <DialogClose asChild>
                                <Button type="button" variant="secondary">
                                    {t("Close")}
                                </Button>
                            </DialogClose>
                            <Button type="submit" disabled={loadingRaw}>
                                {t("Confirm")}
                            </Button>
                        </DialogFooter>
                    </form>
                </ScrollArea>
            </DialogContent>
        </Dialog>
    )
}

function TemplateCopyRawButton({ templateId }: { templateId: number }) {
    const { t } = useTranslation()
    const [loading, setLoading] = useState(false)

    const onCopy = async () => {
        setLoading(true)
        try {
            const raw = await getTemplateRaw(templateId)
            await copyToClipboard(raw)
            toast(t("CopiedToClipboard"))
        } catch (e) {
            console.error(e)
            toast(t("Error"), { description: t("Results.UnExpectedError") })
        } finally {
            setLoading(false)
        }
    }

    return (
        <IconButton icon="clipboard" variant="outline" aria-label={t("Copy")} onClick={onCopy} disabled={loading} />
    )
}

function TemplateMetaDialog({ template }: { template: ModelTemplate }) {
    const { t } = useTranslation()
    const [open, setOpen] = useState(false)
    const detected = useMemo(() => parseDetectedVars(template.detected_vars), [template.detected_vars])
    const nodeVars = useMemo(() => detected.filter((d) => d.scope === "node"), [detected])
    const configVars = useMemo(() => detected.filter((d) => d.scope === "config"), [detected])
    const prettyTemplate = useMemo(() => {
        // avoid escaped JSON string noise in UI
        const t0: any = { ...template }
        if (typeof t0.detected_vars === "string") {
            t0.detected_vars = detected
        }
        return t0
    }, [template, detected])
    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <IconButton icon="expand" variant="outline" aria-label={t("Details")} />
            </DialogTrigger>
            <DialogContent className="sm:max-w-4xl">
                <DialogHeader>
                    <DialogTitle>{t("Details")}</DialogTitle>
                </DialogHeader>
                <ScrollArea className="max-h-[calc(100dvh-12rem)] p-3">
                    <div className="rounded-md border p-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                            <div>
                                <span className="text-foreground/60">ID:</span> {template.id}
                            </div>
                            <div>
                                <span className="text-foreground/60">{t("Type")}:</span>{" "}
                                {template.type || "-"}
                            </div>
                            <div className="sm:col-span-2">
                                <span className="text-foreground/60">{t("Name")}:</span>{" "}
                                {template.name || "-"}
                            </div>
                        </div>
                    </div>

                    <div className="mt-4">
                        <div className="text-sm font-semibold mb-2">{t("DetectedVars")}</div>
                        {!detected.length ? (
                            <div className="text-xs text-foreground/60">-</div>
                        ) : (
                            <div className="space-y-3">
                                <div>
                                    <div className="text-xs font-medium text-foreground/70 mb-2">
                                        node ({nodeVars.length})
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {nodeVars.map((d) => (
                                            <span
                                                key={`node:${d.key}`}
                                                className="text-xs rounded-md border px-2 py-1 bg-muted"
                                            >
                                                {d.key}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                                <div>
                                    <div className="text-xs font-medium text-foreground/70 mb-2">
                                        config ({configVars.length})
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        {configVars.map((d) => (
                                            <span
                                                key={`config:${d.key}`}
                                                className="text-xs rounded-md border px-2 py-1 bg-muted"
                                            >
                                                {d.key}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    <details className="mt-4">
                        <summary className="text-sm font-medium cursor-pointer">{t("AdvancedJSON")}</summary>
                        <pre className="mt-2 text-xs whitespace-pre-wrap break-words">
                            {JSON.stringify(prettyTemplate, null, 2)}
                        </pre>
                    </details>
                </ScrollArea>
                <DialogFooter className="justify-end">
                    <DialogClose asChild>
                        <Button type="button" variant="secondary">
                            {t("Close")}
                        </Button>
                    </DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export default function IdxTemplatesPage() {
    const { t } = useTranslation()
    const { profile } = useAuth()
    const isAdmin = (profile?.role ?? 1) === 0
    const isLoggedIn = !!profile

    const { data, mutate, error, isLoading } = useSWR<ModelTemplate[]>(
        "/api/v1/templates",
        swrFetcher,
        { revalidateOnFocus: false, revalidateOnReconnect: false },
    )

    useEffect(() => {
        if (!error) return
        toast(t("Error"), {
            description: t("Results.ErrorFetchingResource", { error: error.message }),
        })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [error])

    const columns: ColumnDef<ModelTemplate>[] = [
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
        {
            header: "ID",
            accessorKey: "id",
            accessorFn: (row) => row.id,
        },
        {
            header: t("Name"),
            accessorKey: "name",
            accessorFn: (row) => row.name ?? row.title ?? `#${row.id}`,
            cell: ({ row }) => (
                <div className="max-w-56 whitespace-normal break-words">
                    {row.original.name ?? row.original.title ?? `#${row.original.id}`}
                </div>
            ),
        },
        {
            header: t("Type"),
            accessorKey: "type",
            accessorFn: (row) => row.type ?? "",
            cell: ({ row }) => (
                <div className="max-w-32 whitespace-normal break-words">{row.original.type ?? ""}</div>
            ),
        },
        {
            header: t("DetectedVars"),
            accessorKey: "detected_vars",
            accessorFn: (row) => row.detected_vars ?? "",
            cell: ({ row }) => {
                const detected = parseDetectedVars(row.original.detected_vars)
                const node = detected.filter((d) => d.scope === "node").length
                const cfg = detected.filter((d) => d.scope === "config").length
                if (!node && !cfg) return <div className="text-xs text-foreground/60">-</div>
                return (
                    <div className="text-xs text-foreground/70">
                        node:{node} / config:{cfg}
                    </div>
                )
            },
        },
        {
            header: t("UpdatedAt"),
            accessorKey: "updated_at",
            accessorFn: (row) => row.updated_at ?? row.created_at ?? "",
            cell: ({ row }) => {
                const v = row.original.updated_at ?? row.original.created_at
                const d =
                    typeof v === "number"
                        ? new Date(v * 1000)
                        : v
                          ? new Date(v)
                          : null
                return (
                    <div className="text-xs text-foreground/70">
                        {d ? d.toLocaleString() : ""}
                    </div>
                )
            },
        },
        {
            id: "actions",
            header: t("Actions"),
            cell: ({ row }) => {
                const tpl = row.original
                return (
                    <ActionButtonGroup
                        className="flex gap-2"
                        delete={{
                            fn: async (id: number[]) => {
                                await deleteTemplate(id[0])
                            },
                            id: tpl.id,
                            mutate,
                        }}
                    >
                        <>
                            <TemplateMetaDialog template={tpl} />
                            <TemplateCopyRawButton templateId={tpl.id} />
                            {isLoggedIn && (
                                <TemplateUpsertDialog
                                    mode="edit"
                                    initial={tpl}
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
    const table = useReactTable({
        data: dataCache,
        columns,
        getCoreRowModel: getCoreRowModel(),
    })
    const selectedRows = table.getSelectedRowModel().rows
    const selectedTemplateIds = selectedRows.map((r) => r.original.id)

    return (
        <div className="px-3">
            <div className="flex mt-6 mb-4 items-center gap-2">
                <div className="flex-1 min-w-0">
                    <IdxTab />
                </div>
                <HeaderButtonGroup
                    className="flex ml-auto self-end sm:self-auto gap-2 flex-wrap shrink-0"
                    delete={{
                        fn: deleteTemplates,
                        id: selectedRows.map((r) => r.original.id),
                        mutate: mutate,
                    }}
                >
                    {isAdmin && (
                        <TemplateUpsertDialog
                            mode="create"
                            onDone={async () => {
                                await mutate()
                            }}
                        />
                    )}
                    {isAdmin && <TemplateACLHeaderDialog templateIds={selectedTemplateIds} />}
                    {/* quick copy raw content for selected is not supported yet */}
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
                    {table.getHeaderGroups().map((headerGroup) => (
                        <TableRow key={headerGroup.id}>
                            {headerGroup.headers.map((header) => (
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

