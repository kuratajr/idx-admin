import { swrFetcher } from "@/api/api"
import {
    createConfigAssignmentsBulk,
    getConfigAssignmentBatchDetail,
    getConfigAssignmentBatches,
    deleteConfigAssignments,
    getEffectiveConfigAssignment,
    updateConfigAssignment,
} from "@/api/config-assignment"
import { ActionButtonGroup } from "@/components/action-button-group"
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
import { MultiSelect } from "@/components/xui/multi-select"
import { useAuth } from "@/hooks/useAuth"
import { copyToClipboard } from "@/lib/utils"
import type {
    ModelNodeConfig,
    ModelNodeConfigAssignment,
    ModelNodeConfigAssignmentBatch,
    ModelServer,
    ModelServerGroupResponseItem,
} from "@/types"
import { ColumnDef, flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { zodResolver } from "@hookform/resolvers/zod"
import { useEffect, useMemo, useState } from "react"
import { useForm } from "react-hook-form"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import useSWR from "swr"
import { z } from "zod"

const assignmentSchema = z.object({
    config_id: z.number().int().positive(),
    target_type: z.enum(["server", "group", "tag"]), // used for edit mode
    server_id: z.number().int().nonnegative().optional(),
    group_id: z.number().int().nonnegative().optional(),
    tag_name: z.string().optional(),
    priority: z.number().int(),
    enabled: z.boolean(),
})

function normalizeTagName(s: string) {
    return s.trim().toLowerCase()
}

function targetLabel(a: ModelNodeConfigAssignment) {
    switch (a.target_type) {
        case "server":
            return `server:${a.server_id ?? "-"}`
        case "group":
            return `group:${a.group_id ?? "-"}`
        case "tag":
            return `tag:${a.tag_name ?? "-"}`
    }
}

function fmtEpoch(v?: number | string) {
    if (!v) return ""
    const d = typeof v === "number" ? new Date(v * 1000) : new Date(v)
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleString()
}

function shortBatchId(id: string) {
    return id.length > 12 ? `${id.slice(0, 8)}…${id.slice(-4)}` : id
}

function BatchDetailDialog({
    batch,
    open,
    onOpenChange,
}: {
    batch: ModelNodeConfigAssignmentBatch | null
    open: boolean
    onOpenChange: (v: boolean) => void
}) {
    const { t } = useTranslation()
    const { data, isLoading, error, mutate } = useSWR<ModelNodeConfigAssignment[]>(
        open && batch?.batch_id ? `/api/v1/config-assignment-batches/${batch.batch_id}` : null,
        async () => getConfigAssignmentBatchDetail(batch!.batch_id),
        { revalidateOnFocus: false, revalidateOnReconnect: false },
    )

    useEffect(() => {
        if (!error) return
        toast(t("Error"), { description: t("Results.ErrorFetchingResource", { error: error.message }) })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [error])

    const targets = useMemo(() => (data || []).map((x) => targetLabel(x)), [data])

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-3xl">
                <DialogHeader>
                    <DialogTitle>
                        {t("Details")} • {batch ? shortBatchId(batch.batch_id) : "-"}
                    </DialogTitle>
                </DialogHeader>
                <ScrollArea className="max-h-[70vh] pr-4">
                    <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
                            <div className="rounded-md border p-3">
                                <div className="text-xs text-foreground/60 mb-1">{t("Config")}</div>
                                <div className="font-medium">
                                    {batch?.config_id ?? "-"} • {t("Count")}: {batch?.count ?? 0}
                                </div>
                            </div>
                            <div className="rounded-md border p-3">
                                <div className="text-xs text-foreground/60 mb-1">{t("UpdatedAt")}</div>
                                <div className="font-medium">{batch ? fmtEpoch(batch.updated_at ?? batch.created_at) : ""}</div>
                            </div>
                        </div>

                        <div className="rounded-md border p-3">
                            <div className="flex items-center justify-between gap-3">
                                <div className="text-sm font-semibold">{t("Target")}</div>
                                <div className="flex gap-2">
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={async () => {
                                            if (!targets.length) return
                                            await copyToClipboard(targets.join("\n"))
                                            toast(t("CopiedToClipboard"))
                                        }}
                                        disabled={!targets.length}
                                    >
                                        {t("Copy")}
                                    </Button>
                                    <Button variant="secondary" size="sm" onClick={async () => mutate()} disabled={isLoading}>
                                        {t("Refresh")}
                                    </Button>
                                </div>
                            </div>
                            <div className="flex flex-wrap gap-2 pt-3">
                                {isLoading ? (
                                    <div className="text-sm text-foreground/60">{t("Loading")}...</div>
                                ) : targets.length ? (
                                    targets.map((x) => (
                                        <span key={x} className="text-[11px] rounded-md border px-2 py-1 bg-muted">
                                            {x}
                                        </span>
                                    ))
                                ) : (
                                    <div className="text-sm text-foreground/60">-</div>
                                )}
                            </div>
                        </div>
                    </div>
                </ScrollArea>
                <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
                    <DialogClose asChild>
                        <Button variant="secondary">{t("Close")}</Button>
                    </DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

function BatchEditDialog({
    batch,
    open,
    onOpenChange,
    onDone,
    configs,
}: {
    batch: ModelNodeConfigAssignmentBatch | null
    open: boolean
    onOpenChange: (v: boolean) => void
    onDone: () => Promise<void>
    configs: ModelNodeConfig[]
}) {
    const { t } = useTranslation()
    const [saving, setSaving] = useState(false)

    const [bulkTypes, setBulkTypes] = useState<{ server: boolean; group: boolean; tag: boolean }>({
        server: true,
        group: false,
        tag: false,
    })
    const [selectedServers, setSelectedServers] = useState<string[]>([])
    const [selectedGroups, setSelectedGroups] = useState<string[]>([])
    const [tagInput, setTagInput] = useState("")
    const [tags, setTags] = useState<string[]>([])

    const { data: servers } = useSWR<ModelServer[]>("/api/v1/server", swrFetcher)
    const { data: groups } = useSWR<ModelServerGroupResponseItem[]>("/api/v1/server-group", swrFetcher)

    const serverOptions = useMemo(
        () =>
            (servers || []).map((s) => ({
                label: `${s.name} (#${s.id})`,
                value: s.id.toString(),
            })),
        [servers],
    )
    const groupOptions = useMemo(
        () =>
            (groups || []).map((g) => ({
                label: `${g.group.name} (#${g.group.id})`,
                value: g.group.id.toString(),
            })),
        [groups],
    )

    const form = useForm<{ config_id: number; priority: number; enabled: boolean }>({
        defaultValues: {
            config_id: batch?.config_id ?? (configs[0]?.id ?? 0),
            priority: batch?.priority ?? 0,
            enabled: batch?.enabled ?? true,
        },
    })

    useEffect(() => {
        if (!open) return
        form.reset({
            config_id: batch?.config_id ?? (configs[0]?.id ?? 0),
            priority: batch?.priority ?? 0,
            enabled: batch?.enabled ?? true,
        })
        setTagInput("")
        setTags([])
        setSelectedServers([])
        setSelectedGroups([])
        setBulkTypes({ server: false, group: false, tag: false })

        ;(async () => {
            if (!batch?.batch_id) return
            try {
                const rows = await getConfigAssignmentBatchDetail(batch.batch_id)
                const s = rows.filter((r) => r.target_type === "server" && typeof r.server_id === "number").map((r) => r.server_id!.toString())
                const g = rows.filter((r) => r.target_type === "group" && typeof r.group_id === "number").map((r) => r.group_id!.toString())
                const tg = rows.filter((r) => r.target_type === "tag" && typeof r.tag_name === "string").map((r) => normalizeTagName(r.tag_name!))

                setSelectedServers(Array.from(new Set(s)))
                setSelectedGroups(Array.from(new Set(g)))
                setTags(Array.from(new Set(tg)))
                setBulkTypes({
                    server: s.length > 0,
                    group: g.length > 0,
                    tag: tg.length > 0,
                })
            } catch (e) {
                console.error(e)
                toast(t("Error"), { description: t("Results.UnExpectedError") })
            }
        })()
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, batch?.batch_id])

    const addTagsFromText = (text: string) => {
        const parts = text
            .split(/[\s,]+/g)
            .map((p) => normalizeTagName(p))
            .filter(Boolean)
        if (!parts.length) return
        setTags((prev) => {
            const set = new Set(prev)
            for (const p of parts) set.add(p)
            return Array.from(set)
        })
    }

    const save = async () => {
        if (!batch?.batch_id) return
        const values = form.getValues()
        try {
            setSaving(true)

            // finalize any pending tag input
            const pending = tagInput.trim()
            if (pending) {
                addTagsFromText(pending)
                setTagInput("")
            }

            const servers = bulkTypes.server ? selectedServers.map((x) => parseInt(x)) : []
            const groups = bulkTypes.group ? selectedGroups.map((x) => parseInt(x)) : []
            const tg = bulkTypes.tag ? tags : []

            // create NEW batch with desired data
            await createConfigAssignmentsBulk({
                config_id: values.config_id,
                servers: servers.length ? servers : undefined,
                groups: groups.length ? groups : undefined,
                tags: tg.length ? tg : undefined,
                priority: values.priority,
                enabled: values.enabled,
            })

            // delete old batch rows
            const oldRows = (await getConfigAssignmentBatchDetail(batch.batch_id)) ?? []
            const oldIds = oldRows.map((x) => x.id).filter((id) => typeof id === "number")
            if (oldIds.length) {
                await deleteConfigAssignments(oldIds)
            }

            await onDone()
            onOpenChange(false)
            toast(t("Success"))
        } catch (e) {
            console.error(e)
            toast(t("Error"), { description: t("Results.UnExpectedError") })
        } finally {
            setSaving(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>
                        {t("Edit")} • {batch ? shortBatchId(batch.batch_id) : "-"}
                    </DialogTitle>
                </DialogHeader>
                <div className="space-y-3 mt-2">
                    <div className="space-y-1">
                        <label className="text-sm font-medium">{t("Config")}</label>
                        <Select
                            value={form.watch("config_id")?.toString() ?? "0"}
                            onValueChange={(v) => form.setValue("config_id", parseInt(v), { shouldDirty: true })}
                        >
                            <SelectTrigger>
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {(configs || []).map((c) => (
                                    <SelectItem key={c.id} value={c.id.toString()}>
                                        {c.name} (#{c.id})
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="space-y-2">
                        <label className="text-sm font-medium">{t("TargetType")}</label>
                        <div className="flex flex-wrap gap-4">
                            {(["server", "group", "tag"] as const).map((k) => (
                                <label key={k} className="flex items-center gap-2 text-sm">
                                    <Checkbox
                                        checked={bulkTypes[k]}
                                        onCheckedChange={(v) => setBulkTypes((p) => ({ ...p, [k]: !!v }))}
                                    />
                                    {k}
                                </label>
                            ))}
                        </div>
                    </div>

                    {bulkTypes.server && (
                        <div className="space-y-1">
                            <label className="text-sm font-medium">{t("ServerId")}</label>
                            <MultiSelect
                                options={serverOptions}
                                placeholder={t("SelectServer")}
                                defaultValue={selectedServers}
                                onValueChange={(vals) => setSelectedServers(vals)}
                            />
                        </div>
                    )}

                    {bulkTypes.group && (
                        <div className="space-y-1">
                            <label className="text-sm font-medium">{t("GroupId")}</label>
                            <MultiSelect
                                options={groupOptions}
                                placeholder={t("SelectGroup")}
                                defaultValue={selectedGroups}
                                onValueChange={(vals) => setSelectedGroups(vals)}
                            />
                        </div>
                    )}

                    {bulkTypes.tag && (
                        <div className="space-y-1">
                            <label className="text-sm font-medium">{t("TagName")}</label>
                            <Input
                                value={tagInput}
                                placeholder="tag-a, tag-b"
                                onChange={(e) => setTagInput(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === "Tab" || e.key === "," || e.key === " ") {
                                        e.preventDefault()
                                        addTagsFromText(tagInput)
                                        setTagInput("")
                                    }
                                }}
                                onBlur={() => {
                                    if (!tagInput.trim()) return
                                    addTagsFromText(tagInput)
                                    setTagInput("")
                                }}
                            />
                            {!!tags.length && (
                                <div className="flex flex-wrap gap-2 pt-2">
                                    {tags.map((tg) => (
                                        <span
                                            key={tg}
                                            className="text-xs rounded-md border px-2 py-1 bg-muted flex items-center gap-2"
                                        >
                                            {tg}
                                            <button
                                                type="button"
                                                className="text-foreground/60 hover:text-foreground"
                                                onClick={() => setTags((prev) => prev.filter((x) => x !== tg))}
                                            >
                                                ×
                                            </button>
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    <div className="space-y-1">
                        <label className="text-sm font-medium">{t("Priority")}</label>
                        <Input
                            type="number"
                            value={form.watch("priority")}
                            onChange={(e) => form.setValue("priority", parseInt(e.target.value || "0"), { shouldDirty: true })}
                        />
                    </div>
                    <div className="flex items-center gap-3">
                        <Switch
                            checked={form.watch("enabled")}
                            onCheckedChange={(v) => form.setValue("enabled", v, { shouldDirty: true })}
                        />
                        <div className="text-sm font-medium">{t("Enable")}</div>
                    </div>
                    <div className="text-xs text-foreground/60">
                        {t("Count")}: {batch?.count ?? 0}
                    </div>
                </div>
                <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
                    <DialogClose asChild>
                        <Button variant="secondary">{t("Close")}</Button>
                    </DialogClose>
                    <Button onClick={save} disabled={saving}>
                        {t("Confirm")}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

function AssignmentUpsertDialog({
    mode,
    initial,
    configs,
    onDone,
}: {
    mode: "create" | "edit"
    initial?: ModelNodeConfigAssignment
    configs: ModelNodeConfig[]
    onDone: () => Promise<void>
}) {
    const { t } = useTranslation()
    const [open, setOpen] = useState(false)
    const [tagInput, setTagInput] = useState("")
    const [tags, setTags] = useState<string[]>([])
    const [bulkTypes, setBulkTypes] = useState<{ server: boolean; group: boolean; tag: boolean }>({
        server: true,
        group: false,
        tag: false,
    })
    const [selectedServers, setSelectedServers] = useState<string[]>([])
    const [selectedGroups, setSelectedGroups] = useState<string[]>([])

    const { data: servers } = useSWR<ModelServer[]>("/api/v1/server", swrFetcher)
    const { data: groups } = useSWR<ModelServerGroupResponseItem[]>("/api/v1/server-group", swrFetcher)

    const form = useForm<z.infer<typeof assignmentSchema>>({
        resolver: zodResolver(assignmentSchema),
        defaultValues: {
            config_id: initial?.config_id ?? (configs[0]?.id ?? 0),
            target_type: (initial?.target_type as any) ?? "server",
            server_id: initial?.server_id ?? 0,
            group_id: initial?.group_id ?? 0,
            tag_name: initial?.tag_name ?? "",
            priority: initial?.priority ?? 0,
            enabled: initial?.enabled ?? true,
        },
    })

    const targetType = form.watch("target_type")
    const selectedServerId = form.watch("server_id") ?? 0
    const selectedGroupId = form.watch("group_id") ?? 0
    const serverOptions = useMemo(
        () =>
            (servers || []).map((s) => ({
                label: `${s.name} (#${s.id})`,
                value: s.id.toString(),
            })),
        [servers],
    )
    const groupOptions = useMemo(
        () =>
            (groups || []).map((g) => ({
                label: `${g.group.name} (#${g.group.id})`,
                value: g.group.id.toString(),
            })),
        [groups],
    )

    useEffect(() => {
        if (!open) return
        form.reset({
            config_id: initial?.config_id ?? (configs[0]?.id ?? 0),
            target_type: (initial?.target_type as any) ?? "server",
            server_id: initial?.server_id ?? 0,
            group_id: initial?.group_id ?? 0,
            tag_name: initial?.tag_name ?? "",
            priority: initial?.priority ?? 0,
            enabled: initial?.enabled ?? true,
        })
        setTagInput("")
        setTags(initial?.tag_name ? [normalizeTagName(initial.tag_name)] : [])
        setBulkTypes({
            server: true,
            group: false,
            tag: false,
        })
        setSelectedServers(initial?.server_id ? [initial.server_id.toString()] : [])
        setSelectedGroups(initial?.group_id ? [initial.group_id.toString()] : [])
    }, [open, initial?.id, configs.length])

    useEffect(() => {
        if (!open) return
        // clear irrelevant fields when switching target type
        if (targetType !== "server") form.setValue("server_id", 0, { shouldDirty: true })
        if (targetType !== "group") form.setValue("group_id", 0, { shouldDirty: true })
        if (targetType !== "tag") {
            setTagInput("")
            setTags([])
            form.setValue("tag_name", "", { shouldDirty: true })
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [targetType, open])

    const addTagsFromText = (text: string) => {
        const parts = text
            .split(/[\s,]+/g)
            .map((p) => normalizeTagName(p))
            .filter(Boolean)
        if (!parts.length) return
        setTags((prev) => {
            const set = new Set(prev)
            for (const p of parts) set.add(p)
            return Array.from(set)
        })
    }

    const onSubmit = async (values: z.infer<typeof assignmentSchema>) => {
        try {
            if (mode === "create") {
                // BULK create (admin-only): allow picking multiple types + multiple items
                const pending = tagInput.trim()
                if (pending) {
                    addTagsFromText(pending)
                    setTagInput("")
                }
                const servers = bulkTypes.server ? selectedServers.map((x) => parseInt(x)) : []
                const groups = bulkTypes.group ? selectedGroups.map((x) => parseInt(x)) : []
                const tg = bulkTypes.tag ? tags : []

                await createConfigAssignmentsBulk({
                    config_id: values.config_id,
                    servers: servers.length ? servers : undefined,
                    groups: groups.length ? groups : undefined,
                    tags: tg.length ? tg : undefined,
                    priority: values.priority,
                    enabled: values.enabled,
                })
            } else {
                if (!initial?.id) throw new Error("Missing assignment id")
                const payload: any = {
                    priority: values.priority,
                    enabled: values.enabled,
                }
                if (values.target_type === "tag" && values.tag_name) {
                    payload.tag_name = normalizeTagName(values.tag_name)
                }
                await updateConfigAssignment(initial.id, payload)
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
                            <label className="text-sm font-medium">{t("Config")}</label>
                            <Select
                                value={form.watch("config_id") ? form.watch("config_id").toString() : ""}
                                onValueChange={(v) => form.setValue("config_id", parseInt(v), { shouldDirty: true })}
                                disabled={mode === "edit"}
                            >
                                <SelectTrigger>
                                    <SelectValue placeholder={t("SelectConfig")} />
                                </SelectTrigger>
                                <SelectContent>
                                    {configs.map((c) => (
                                        <SelectItem key={c.id} value={c.id.toString()}>
                                            {c.name} (#{c.id})
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>

                        {mode === "edit" ? (
                            <div className="space-y-1">
                                <label className="text-sm font-medium">{t("TargetType")}</label>
                                <Select
                                    value={targetType}
                                    onValueChange={(v) =>
                                        form.setValue("target_type", v as any, { shouldDirty: true })
                                    }
                                    disabled
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="server">server</SelectItem>
                                        <SelectItem value="group">group</SelectItem>
                                        <SelectItem value="tag">tag</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        ) : (
                            <div className="space-y-2">
                                <label className="text-sm font-medium">{t("TargetType")}</label>
                                <div className="flex flex-wrap gap-4">
                                    {(["server", "group", "tag"] as const).map((k) => (
                                        <label key={k} className="flex items-center gap-2 text-sm">
                                            <Checkbox
                                                checked={bulkTypes[k]}
                                                onCheckedChange={(v) =>
                                                    setBulkTypes((p) => ({ ...p, [k]: !!v }))
                                                }
                                            />
                                            {k}
                                        </label>
                                    ))}
                                </div>
                            </div>
                        )}

                        {(mode === "edit" ? targetType === "server" : bulkTypes.server) && (
                            <div className="space-y-1">
                                <label className="text-sm font-medium">{t("ServerId")}</label>
                                <MultiSelect
                                    options={serverOptions}
                                    placeholder={t("SelectServer")}
                                    defaultValue={
                                        mode === "edit"
                                            ? selectedServerId
                                                ? [selectedServerId.toString()]
                                                : []
                                            : selectedServers
                                    }
                                    onValueChange={(vals) => {
                                        if (mode === "edit") {
                                            const last = vals[vals.length - 1]
                                            form.setValue("server_id", last ? parseInt(last) : 0, { shouldDirty: true })
                                        } else {
                                            setSelectedServers(vals)
                                        }
                                    }}
                                    disabled={mode === "edit"}
                                />
                            </div>
                        )}
                        {(mode === "edit" ? targetType === "group" : bulkTypes.group) && (
                            <div className="space-y-1">
                                <label className="text-sm font-medium">{t("GroupId")}</label>
                                <MultiSelect
                                    options={groupOptions}
                                    placeholder={t("SelectGroup")}
                                    defaultValue={
                                        mode === "edit"
                                            ? selectedGroupId
                                                ? [selectedGroupId.toString()]
                                                : []
                                            : selectedGroups
                                    }
                                    onValueChange={(vals) => {
                                        if (mode === "edit") {
                                            const last = vals[vals.length - 1]
                                            form.setValue("group_id", last ? parseInt(last) : 0, { shouldDirty: true })
                                        } else {
                                            setSelectedGroups(vals)
                                        }
                                    }}
                                    disabled={mode === "edit"}
                                />
                            </div>
                        )}
                        {(mode === "edit" ? targetType === "tag" : bulkTypes.tag) && (
                            <div className="space-y-1">
                                <label className="text-sm font-medium">{t("TagName")}</label>
                                {mode === "edit" ? (
                                    <Input
                                        value={form.watch("tag_name") ?? ""}
                                        onChange={(e) =>
                                            form.setValue("tag_name", e.target.value, { shouldDirty: true })
                                        }
                                    />
                                ) : (
                                    <>
                                        <Input
                                            value={tagInput}
                                            placeholder="tag-a, tag-b"
                                            onChange={(e) => setTagInput(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter" || e.key === "Tab" || e.key === "," || e.key === " ") {
                                                    e.preventDefault()
                                                    addTagsFromText(tagInput)
                                                    setTagInput("")
                                                }
                                            }}
                                            onBlur={() => {
                                                if (!tagInput.trim()) return
                                                addTagsFromText(tagInput)
                                                setTagInput("")
                                            }}
                                        />
                                        {!!tags.length && (
                                            <div className="flex flex-wrap gap-2 pt-2">
                                                {tags.map((tg) => (
                                                    <span
                                                        key={tg}
                                                        className="text-xs rounded-md border px-2 py-1 bg-muted flex items-center gap-2"
                                                    >
                                                        {tg}
                                                        <button
                                                            type="button"
                                                            className="text-foreground/60 hover:text-foreground"
                                                            onClick={() => setTags((prev) => prev.filter((x) => x !== tg))}
                                                        >
                                                            ×
                                                        </button>
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>
                        )}

                        <div className="space-y-1">
                            <label className="text-sm font-medium">{t("Priority")}</label>
                            <Input
                                type="number"
                                value={form.watch("priority")}
                                onChange={(e) =>
                                    form.setValue("priority", parseInt(e.target.value || "0"), {
                                        shouldDirty: true,
                                    })
                                }
                            />
                        </div>

                        <div className="flex items-center gap-3">
                            <Switch
                                checked={form.watch("enabled")}
                                onCheckedChange={(v) => form.setValue("enabled", v, { shouldDirty: true })}
                            />
                            <span className="text-sm">{t("Enable")}</span>
                        </div>

                        <DialogFooter className="justify-end">
                            <DialogClose asChild>
                                <Button type="button" variant="secondary">
                                    {t("Close")}
                                </Button>
                            </DialogClose>
                            <Button type="submit">{t("Confirm")}</Button>
                        </DialogFooter>
                    </form>
                </ScrollArea>
            </DialogContent>
        </Dialog>
    )
}

function EffectiveResolverCard() {
    const { t } = useTranslation()
    const [mode, setMode] = useState<"server" | "group" | "tag">("server")
    const [value, setValue] = useState("")
    const [result, setResult] = useState<any>(null)
    const [loading, setLoading] = useState(false)

    const resolve = async () => {
        setLoading(true)
        setResult(null)
        try {
            const q: any = {}
            if (mode === "server") q.server_id = parseInt(value || "0")
            if (mode === "group") q.group_id = parseInt(value || "0")
            if (mode === "tag") q.tag_name = normalizeTagName(value || "")
            const r = await getEffectiveConfigAssignment(q)
            setResult(r)
        } catch (e) {
            console.error(e)
            toast(t("Error"), { description: (e as any)?.message || t("Results.UnExpectedError") })
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="rounded-md border p-3 mt-6 space-y-3">
            <div className="flex items-center justify-between">
                <div className="text-sm font-semibold">{t("EffectiveResolver")}</div>
                <div className="flex gap-2">
                    <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                            if (!result) return
                            await copyToClipboard(JSON.stringify(result, null, 2))
                            toast(t("CopiedToClipboard"))
                        }}
                        disabled={!result}
                    >
                        {t("Copy")}
                    </Button>
                    <Button size="sm" onClick={resolve} disabled={loading}>
                        {t("Resolve")}
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                    <div className="text-sm font-medium">{t("TargetType")}</div>
                    <Select value={mode} onValueChange={(v) => setMode(v as any)}>
                        <SelectTrigger>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="server">server_id</SelectItem>
                            <SelectItem value="group">group_id</SelectItem>
                            <SelectItem value="tag">tag_name</SelectItem>
                        </SelectContent>
                    </Select>
                </div>
                <div className="space-y-1 sm:col-span-2">
                    <div className="text-sm font-medium">
                        {mode === "server" ? t("ServerId") : mode === "group" ? t("GroupId") : t("TagName")}
                    </div>
                    <Input value={value} onChange={(e) => setValue(e.target.value)} />
                </div>
            </div>

            <pre className="text-xs whitespace-pre-wrap break-words bg-muted rounded-md p-3 min-h-20">
                {loading ? `${t("Loading")}...` : result ? JSON.stringify(result, null, 2) : "-"}
            </pre>
        </div>
    )
}

function EffectiveResolverDialog() {
    const { t } = useTranslation()
    return (
        <Dialog>
            <DialogTrigger asChild>
                <IconButton icon="expand" aria-label={t("EffectiveResolver")} />
            </DialogTrigger>
            <DialogContent className="max-w-3xl">
                <DialogHeader>
                    <DialogTitle>{t("EffectiveResolver")}</DialogTitle>
                </DialogHeader>
                <ScrollArea className="max-h-[75vh] pr-4">
                    <EffectiveResolverCard />
                </ScrollArea>
                <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
                    <DialogClose asChild>
                        <Button variant="secondary">{t("Close")}</Button>
                    </DialogClose>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}

export default function IdxNodeGroupPage() {
    const { t } = useTranslation()
    const { profile } = useAuth()
    const isAdmin = (profile?.role ?? 1) === 0

    const { data: configs } = useSWR<ModelNodeConfig[]>("/api/v1/configs", swrFetcher)
    const {
        data: batches,
        mutate: mutateBatches,
        error,
        isLoading,
    } = useSWR<ModelNodeConfigAssignmentBatch[]>(
        isAdmin ? "/api/v1/config-assignment-batches" : null,
        async () => getConfigAssignmentBatches(),
        { revalidateOnFocus: false, revalidateOnReconnect: false },
    )

    useEffect(() => {
        if (!error) return
        toast(t("Error"), { description: t("Results.ErrorFetchingResource", { error: error.message }) })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [error])

    const configNameById = useMemo(() => {
        const m = new Map<number, string>()
        for (const c of configs || []) m.set(c.id, c.name)
        return m
    }, [configs])

    const [detailOpen, setDetailOpen] = useState(false)
    const [activeBatch, setActiveBatch] = useState<ModelNodeConfigAssignmentBatch | null>(null)
    const [editOpen, setEditOpen] = useState(false)

    const openBatch = (b: ModelNodeConfigAssignmentBatch) => {
        setActiveBatch(b)
        setDetailOpen(true)
    }

    const openBatchEdit = (b: ModelNodeConfigAssignmentBatch) => {
        setActiveBatch(b)
        setEditOpen(true)
    }

    const deleteBatch = async (batchId: string) => {
        const rows = await getConfigAssignmentBatchDetail(batchId)
        await deleteConfigAssignments(rows.map((x) => x.id))
    }

    const setBatchEnabled = async (batchId: string, enabled: boolean) => {
        const rows = await getConfigAssignmentBatchDetail(batchId)
        for (const r of rows) await updateConfigAssignment(r.id, { enabled })
    }

    const columns: ColumnDef<ModelNodeConfigAssignmentBatch>[] = [
        {
            id: "select",
            header: ({ table }) => (
                <Checkbox
                    checked={table.getIsAllPageRowsSelected() || (table.getIsSomePageRowsSelected() && "indeterminate")}
                    onCheckedChange={(v) => table.toggleAllPageRowsSelected(!!v)}
                    aria-label="Select all"
                />
            ),
            cell: ({ row }) => (
                <Checkbox checked={row.getIsSelected()} onCheckedChange={(v) => row.toggleSelected(!!v)} />
            ),
        },
        {
            header: "ID",
            accessorKey: "batch_id",
            accessorFn: (r) => r.batch_id,
            cell: ({ row }) => <div className="text-xs font-mono">{shortBatchId(row.original.batch_id)}</div>,
        },
        {
            header: t("Config"),
            accessorKey: "config_id",
            accessorFn: (r) => r.config_id,
            cell: ({ row }) => (
                <div className="max-w-48 whitespace-normal break-words">
                    {configNameById.get(row.original.config_id) ?? `#${row.original.config_id}`} (#{row.original.config_id})
                </div>
            ),
        },
        {
            header: t("Count"),
            accessorKey: "count",
            accessorFn: (r) => r.count,
            cell: ({ row }) => <div className="text-xs">{row.original.count}</div>,
        },
        {
            header: t("Priority"),
            accessorKey: "priority",
            accessorFn: (r) => r.priority,
        },
        {
            header: t("Enable"),
            accessorKey: "enabled",
            accessorFn: (r) => r.enabled,
            cell: ({ row }) => (
                <Switch
                    checked={row.original.enabled}
                    onCheckedChange={async (v) => {
                        try {
                            await setBatchEnabled(row.original.batch_id, v)
                            await mutateBatches()
                        } catch (e) {
                            console.error(e)
                            toast(t("Error"), { description: t("Results.UnExpectedError") })
                        }
                    }}
                />
            ),
        },
        {
            header: t("UpdatedAt"),
            accessorKey: "updated_at",
            accessorFn: (r) => r.updated_at ?? r.created_at ?? "",
            cell: ({ row }) => {
                return <div className="text-xs text-foreground/70">{fmtEpoch(row.original.updated_at ?? row.original.created_at)}</div>
            },
        },
        {
            id: "actions",
            header: t("Actions"),
            cell: ({ row }) => {
                return (
                    <ActionButtonGroup
                        className="flex gap-2"
                        delete={{
                            fn: async () => {
                                await deleteBatch(row.original.batch_id)
                            },
                            // ActionButtonGroup expects a number; keep stable id via hash-like mapping
                            id: row.index + 1,
                            mutate: mutateBatches as any,
                        }}
                    >
                        <>
                            <IconButton icon="user-pen" aria-label={t("Edit")} onClick={() => openBatchEdit(row.original)} />
                            <IconButton icon="expand" aria-label={t("Details")} onClick={() => openBatch(row.original)} />
                        </>
                    </ActionButtonGroup>
                )
            },
        },
    ]

    const dataCache = useMemo(() => batches ?? [], [batches])
    const table = useReactTable({
        data: dataCache,
        columns,
        getCoreRowModel: getCoreRowModel(),
        getRowId: (row) => row.batch_id,
    })
    const selectedRows = table.getSelectedRowModel().rows
    const selectedBatchIds = selectedRows.map((r) => r.original.batch_id)

    return (
        <div className="px-3">
            <div className="flex mt-6 mb-4 items-center gap-2">
                <div className="flex-1 min-w-0">
                    <IdxTab />
                </div>
                {isAdmin && (
                    <div className="flex ml-auto self-end sm:self-auto gap-2 flex-wrap shrink-0">
                        <AssignmentUpsertDialog
                            mode="create"
                            configs={configs || []}
                            onDone={async () => {
                                await mutateBatches()
                            }}
                        />
                        <IconButton
                            icon="trash"
                            aria-label={t("Delete")}
                            variant="destructive"
                            disabled={!selectedBatchIds.length}
                            onClick={async () => {
                                try {
                                    for (const bid of selectedBatchIds) await deleteBatch(bid)
                                    table.resetRowSelection()
                                    await mutateBatches()
                                } catch (e) {
                                    console.error(e)
                                    toast(t("Error"), { description: t("Results.UnExpectedError") })
                                }
                            }}
                        />
                        <IconButton icon="update" onClick={async () => mutateBatches()} aria-label={t("Refresh")} />
                        <EffectiveResolverDialog />
                    </div>
                )}
            </div>

            {!isAdmin ? (
                <div className="rounded-md border p-4 text-sm text-foreground/70">{t("PermissionDenied")}</div>
            ) : null}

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

            <BatchDetailDialog batch={activeBatch} open={detailOpen} onOpenChange={setDetailOpen} />
            <BatchEditDialog
                batch={activeBatch}
                open={editOpen}
                onOpenChange={setEditOpen}
                configs={configs || []}
                onDone={async () => {
                    await mutateBatches()
                }}
            />
        </div>
    )
}

