import { swrFetcher } from "@/api/api"
import { deleteServer, forceUpdateServer } from "@/api/server"
import { ActionButtonGroup } from "@/components/action-button-group"
import { BatchMoveServerIcon } from "@/components/batch-move-server-icon"
import { CopyButton } from "@/components/copy-button"
import { HeaderButtonGroup } from "@/components/header-button-group"
import { InstallCommandsMenu } from "@/components/install-commands"
import { NoteMenu } from "@/components/note-menu"
import { ServerCard } from "@/components/server"
import { ServerConfigCard } from "@/components/server-config"
import { ServerConfigCardBatch } from "@/components/server-config-batch"
import { ServerTunnelCard } from "@/components/server-tunnel"
import { ServerGcpTokenMenuItem } from "@/components/server-gcp-token"
import { TerminalButton } from "@/components/terminal"
import { Checkbox } from "@/components/ui/checkbox"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Input } from "@/components/ui/input"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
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
import { IconButton } from "@/components/xui/icon-button"
import { useServer } from "@/hooks/useServer"
import { joinIP } from "@/lib/utils"
import { ModelServerTaskResponse, ModelServer as Server } from "@/types"
import { ColumnDef, flexRender, getCoreRowModel, useReactTable } from "@tanstack/react-table"
import { useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import useSWR from "swr"

function isServerOnline(s: Server) {
    const v = s.last_active
    if (!v) return false
    const t = new Date(v).getTime()
    if (Number.isNaN(t)) return false
    // Consider online if active within last 2 minutes.
    return Date.now() - t <= 2 * 60 * 1000
}

export default function ServerPage() {
    const { t } = useTranslation()
    const { data, mutate, error, isLoading } = useSWR<Server[]>("/api/v1/server", swrFetcher, {
        revalidateOnFocus: false,
        revalidateOnReconnect: false,
    })
    const { serverGroups } = useServer()

    const [filterName, setFilterName] = useState("")
    const [filterGroupId, setFilterGroupId] = useState<string>("all")
    const [filterStatus, setFilterStatus] = useState<"all" | "online" | "offline">("all")
    const [filterNameEnabled, setFilterNameEnabled] = useState(false)
    const [filterGroupEnabled, setFilterGroupEnabled] = useState(false)
    const [filterStatusEnabled, setFilterStatusEnabled] = useState(false)
    const [sortBy, setSortBy] = useState<"name" | "id" | "last_active">("name")
    const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc")

    useEffect(() => {
        if (error)
            toast(t("Error"), {
                description: t("Results.ErrorFetchingResource", { error: error.message }),
            })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [error])

    const columns: ColumnDef<Server>[] = [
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
            accessorFn: (row) => `${row.id}(${row.display_index})`,
        },
        {
            header: t("Name"),
            accessorKey: "name",
            accessorFn: (row) => row.name,
            cell: ({ row }) => {
                const s = row.original
                const online = isServerOnline(s)
                return (
                    <div className="max-w-32 whitespace-normal break-words flex items-center gap-2">
                        <span
                            className={[
                                "inline-block h-2.5 w-2.5 rounded-full shrink-0",
                                online ? "bg-emerald-500" : "bg-rose-500",
                            ].join(" ")}
                            title={online ? "online" : "offline"}
                        />
                        <span className="break-words">{s.name}</span>
                    </div>
                )
            },
        },
        {
            header: t("Group"),
            accessorKey: "groups",
            accessorFn: (row) => {
                return (
                    serverGroups
                        ?.filter((sg) => sg.servers?.includes(row.id))
                        .map((sg) => sg.group.id) || []
                )
            },
        },
        {
            id: "ip",
            header: "IP",
            cell: ({ row }) => {
                const s = row.original
                return (
                    <div className="max-w-24 whitespace-normal break-words">
                        {joinIP(s.geoip?.ip)}
                    </div>
                )
            },
        },
        {
            header: t("Version"),
            accessorKey: "host.version",
            accessorFn: (row) => row.host.version || t("Unknown"),
        },
        {
            header: t("EnableDDNS"),
            accessorKey: "enableDDNS",
            accessorFn: (row) => row.enable_ddns ?? false,
        },
        {
            header: t("HideForGuest"),
            accessorKey: "hideForGuest",
            accessorFn: (row) => row.hide_for_guest ?? false,
        },
        {
            id: "note",
            header: t("Note"),
            cell: ({ row }) => {
                const s = row.original
                return <NoteMenu note={{ private: s.note, public: s.public_note }} />
            },
        },
        {
            id: "uuid",
            header: "UUID",
            cell: ({ row }) => {
                const s = row.original
                return <CopyButton text={s.uuid} />
            },
        },
        {
            id: "actions",
            header: t("Actions"),
            cell: ({ row }) => {
                const s = row.original
                const online = isServerOnline(s)
                return (
                    <ActionButtonGroup
                        className="flex gap-2"
                        delete={{ fn: deleteServer, id: s.id, mutate: mutate }}
                    >
                        <>
                            <ServerCard mutate={mutate} data={s} />
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <IconButton
                                        icon="more"
                                        variant="outline"
                                        aria-label="More actions"
                                    />
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                    <DropdownMenuItem asChild>
                                        <TerminalButton id={s.id} menuItem />
                                    </DropdownMenuItem>
                                    <ServerGcpTokenMenuItem server={s} mutate={mutate} />
                                    <DropdownMenuItem asChild>
                                        <ServerConfigCard sid={s.id} variant="ghost" menuItem />
                                    </DropdownMenuItem>
                                    <DropdownMenuItem asChild>
                                        <ServerTunnelCard sid={s.id} variant="ghost" menuItem hintOffline={!online} />
                                    </DropdownMenuItem>
                                    <DropdownMenuItem asChild>
                                        <InstallCommandsMenu uuid={s.uuid} menuItem />
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </>
                    </ActionButtonGroup>
                )
            },
        },
    ]

    const dataCache = useMemo(() => {
        const list = data ?? []
        const nameQ = filterNameEnabled ? filterName.trim().toLowerCase() : ""
        const groupId = filterGroupEnabled && filterGroupId !== "all" ? parseInt(filterGroupId) : null

        const filtered = list.filter((s) => {
            if (nameQ) {
                const name = (s.name ?? "").toLowerCase()
                if (!name.includes(nameQ)) return false
            }
            if (filterStatusEnabled && filterStatus !== "all") {
                const online = isServerOnline(s)
                if (filterStatus === "online" && !online) return false
                if (filterStatus === "offline" && online) return false
            }
            if (groupId != null && !Number.isNaN(groupId)) {
                const inGroup =
                    serverGroups?.some((sg) => sg.group.id === groupId && sg.servers?.includes(s.id)) ?? false
                if (!inGroup) return false
            }
            return true
        })

        const getKey = (s: Server) => {
            switch (sortBy) {
                case "id":
                    return s.id
                case "last_active": {
                    const t = new Date(s.last_active || 0).getTime()
                    return Number.isNaN(t) ? 0 : t
                }
                case "name":
                default:
                    return (s.name ?? "").toLowerCase()
            }
        }
        const dir = sortOrder === "asc" ? 1 : -1
        return [...filtered].sort((a, b) => {
            const ka = getKey(a) as any
            const kb = getKey(b) as any
            if (ka < kb) return -1 * dir
            if (ka > kb) return 1 * dir
            return 0
        })
    }, [
        data,
        filterNameEnabled,
        filterGroupEnabled,
        filterStatusEnabled,
        filterName,
        filterGroupId,
        filterStatus,
        serverGroups,
        sortBy,
        sortOrder,
    ])

    const table = useReactTable({
        data: dataCache,
        columns,
        getCoreRowModel: getCoreRowModel(),
    })

    const selectedRows = table.getSelectedRowModel().rows

    return (
        <div className="px-3 max-w-7xl mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between w-full gap-3 mt-6 mb-4">
                <h1 className="text-3xl font-bold tracking-tight">{t("Server")}</h1>
                <HeaderButtonGroup
                    className="flex gap-2 flex-wrap shrink-0"
                    delete={{
                        fn: deleteServer,
                        id: selectedRows.map((r) => r.original.id),
                        mutate: mutate,
                    }}
                >
                    <Popover>
                        <PopoverTrigger asChild>
                            <IconButton icon="cog" variant="outline" aria-label="Filter" />
                        </PopoverTrigger>
                        <PopoverContent align="end" className="w-80">
                            <div className="space-y-4">
                                <div className="space-y-2">
                                    <div className="text-sm font-medium">Filter</div>
                                    <div className="flex flex-wrap gap-3">
                                        <label className="flex items-center gap-2 text-sm">
                                            <Checkbox
                                                checked={filterNameEnabled}
                                                onCheckedChange={(v) => setFilterNameEnabled(!!v)}
                                            />
                                            {t("Name")}
                                        </label>
                                        <label className="flex items-center gap-2 text-sm">
                                            <Checkbox
                                                checked={filterGroupEnabled}
                                                onCheckedChange={(v) => setFilterGroupEnabled(!!v)}
                                            />
                                            {t("Group")}
                                        </label>
                                        <label className="flex items-center gap-2 text-sm">
                                            <Checkbox
                                                checked={filterStatusEnabled}
                                                onCheckedChange={(v) => setFilterStatusEnabled(!!v)}
                                            />
                                            Status
                                        </label>
                                    </div>
                                </div>
                                {filterNameEnabled ? (
                                    <>
                                        <div className="space-y-2">
                                            <div className="text-sm font-medium">{t("Name")}</div>
                                            <Input
                                                value={filterName}
                                                placeholder="search..."
                                                onChange={(e) => setFilterName(e.target.value)}
                                            />
                                        </div>
                                    </>
                                ) : null}
                                {filterGroupEnabled ? (
                                    <>
                                        <div className="space-y-2">
                                            <div className="text-sm font-medium">{t("Group")}</div>
                                            <Select value={filterGroupId} onValueChange={setFilterGroupId}>
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="all">All</SelectItem>
                                                    {(serverGroups || []).map((sg) => (
                                                        <SelectItem key={sg.group.id} value={String(sg.group.id)}>
                                                            {sg.group.name} (#{sg.group.id})
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </>
                                ) : null}
                                {filterStatusEnabled ? (
                                    <>
                                        <div className="space-y-2">
                                            <div className="text-sm font-medium">Status</div>
                                            <Select value={filterStatus} onValueChange={(v) => setFilterStatus(v as any)}>
                                                <SelectTrigger>
                                                    <SelectValue />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    <SelectItem value="all">All</SelectItem>
                                                    <SelectItem value="online">Online</SelectItem>
                                                    <SelectItem value="offline">Offline</SelectItem>
                                                </SelectContent>
                                            </Select>
                                        </div>
                                    </>
                                ) : null}
                                <div className="space-y-2">
                                    <div className="text-sm font-medium">Sort by</div>
                                    <Select value={sortBy} onValueChange={(v) => setSortBy(v as any)}>
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="name">Name</SelectItem>
                                            <SelectItem value="id">ID</SelectItem>
                                            <SelectItem value="last_active">Last active</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-2">
                                    <div className="text-sm font-medium">Sort order</div>
                                    <Select value={sortOrder} onValueChange={(v) => setSortOrder(v as any)}>
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="asc">Asc</SelectItem>
                                            <SelectItem value="desc">Desc</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="pt-1">
                                    <Button
                                        variant="secondary"
                                        className="w-full"
                                        onClick={() => {
                                            setFilterNameEnabled(false)
                                            setFilterGroupEnabled(false)
                                            setFilterStatusEnabled(false)
                                            setFilterName("")
                                            setFilterGroupId("all")
                                            setFilterStatus("all")
                                            setSortBy("name")
                                            setSortOrder("asc")
                                        }}
                                    >
                                        Clear
                                    </Button>
                                </div>
                            </div>
                        </PopoverContent>
                    </Popover>
                    <IconButton
                        icon="update"
                        onClick={async () => {
                            const id = selectedRows.map((r) => r.original.id)
                            if (id.length < 1) {
                                toast(t("Error"), {
                                    description: t("Results.SelectAtLeastOneServer"),
                                })
                                return
                            }

                            let resp: ModelServerTaskResponse = {}
                            try {
                                resp = await forceUpdateServer(id)
                            } catch (e) {
                                console.error(e)
                                toast(t("Error"), {
                                    description: t("Results.UnExpectedError"),
                                })
                                return
                            }
                            toast(t("Done"), {
                                description:
                                    t("Results.ForceUpdate") +
                                    (resp.success?.length
                                        ? t(`Success`) + ` [${resp.success.join(",")}]`
                                        : "") +
                                    (resp.failure?.length
                                        ? t(`Failure`) + ` [${resp.failure.join(",")}]`
                                        : "") +
                                    (resp.offline?.length
                                        ? t(`Offline`) + ` [${resp.offline.join(",")}]`
                                        : ""),
                            })
                        }}
                    />
                    <BatchMoveServerIcon serverIds={selectedRows.map((r) => r.original.id)} />
                    <ServerConfigCardBatch
                        sid={selectedRows.map((r) => r.original.id)}
                        className="shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] bg-yellow-600 text-white hover:bg-yellow-500 dark:hover:bg-yellow-700 rounded-lg"
                    />
                    <InstallCommandsMenu className="shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] bg-blue-700 text-white hover:bg-blue-600 dark:hover:bg-blue-800 rounded-lg" />
                </HeaderButtonGroup>
            </div>
            <div className="rounded-md border overflow-x-auto">
                <Table className="min-w-[960px]">
                    <TableHeader className="sticky top-0 bg-background z-10">
                        {table.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id}>
                                {headerGroup.headers.map((header) => {
                                    return (
                                        <TableHead key={header.id} className="text-sm">
                                            {header.isPlaceholder
                                                ? null
                                                : flexRender(
                                                      header.column.columnDef.header,
                                                      header.getContext(),
                                                  )}
                                        </TableHead>
                                    )
                                })}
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
                                <TableRow
                                    key={row.id}
                                    data-state={row.getIsSelected() && "selected"}
                                >
                                    {row.getVisibleCells().map((cell) => (
                                        <TableCell key={cell.id} className="text-xsm">
                                            {flexRender(
                                                cell.column.columnDef.cell,
                                                cell.getContext(),
                                            )}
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
        </div>
    )
}
