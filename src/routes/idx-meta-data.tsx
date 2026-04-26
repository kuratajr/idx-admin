import { getRawConfigMeta, getRawConfigText, putRawConfig } from "@/api/raw-config"
import { getIDXDebugToken, getIDXPreviewScript, type IdxDebugTokenResponse } from "@/api/idx-preview"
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
    DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { IconButton } from "@/components/xui/icon-button"
import { useAuth } from "@/hooks/useAuth"
import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import useSWR from "swr"

function fmtEpoch(v?: number) {
    if (!v) return "-"
    const d = new Date(v * 1000)
    return Number.isNaN(d.getTime()) ? "-" : d.toLocaleString()
}

export default function IdxMetaDataPage() {
    const { t } = useTranslation()
    const { profile } = useAuth()
    const isAdmin = (profile?.role ?? 1) === 0

    const {
        data: meta,
        error: metaError,
        isLoading: metaLoading,
        mutate: mutateMeta,
    } = useSWR(isAdmin ? "/api/v1/raw-config/meta" : null, async () => getRawConfigMeta(), {
        revalidateOnFocus: false,
        revalidateOnReconnect: false,
    })

    const {
        data: rawText,
        error: rawError,
        isLoading: rawLoading,
        mutate: mutateRaw,
    } = useSWR("/api/v1/raw-config", async () => getRawConfigText(), {
        revalidateOnFocus: false,
        revalidateOnReconnect: false,
    })

    useEffect(() => {
        if (metaError) toast(t("Error"), { description: t("Results.ErrorFetchingResource", { error: metaError.message }) })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [metaError])

    useEffect(() => {
        if (rawError) toast(t("Error"), { description: t("Results.ErrorFetchingResource", { error: rawError.message }) })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rawError])

    const [content, setContent] = useState("")
    const [touched, setTouched] = useState(false)
    const [saving, setSaving] = useState(false)

    const [previewOpen, setPreviewOpen] = useState(false)
    const [workspaceSlug, setWorkspaceSlug] = useState("")
    const [previewLoading, setPreviewLoading] = useState(false)
    const [previewText, setPreviewText] = useState("")
    const [debugInfoOpen, setDebugInfoOpen] = useState(false)
    const [debugLoading, setDebugLoading] = useState(false)
    const [debugData, setDebugData] = useState<IdxDebugTokenResponse | null>(null)
    const [debugDataSlug, setDebugDataSlug] = useState<string>("")

    useEffect(() => {
        if (touched) return
        if (typeof rawText !== "string") return
        setContent(rawText)
    }, [rawText, touched])

    return (
        <div className="px-3 pb-4">
            <div className="mt-6 mb-4 flex items-center gap-2">
                <div className="flex-1 min-w-0">
                    <IdxTab />
                </div>
            </div>

            <div className="space-y-3">
                <div className="rounded-lg border bg-card flex flex-col">
                    <div className="p-3 sm:p-4 border-b">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                            <div className="flex items-center gap-2 flex-wrap">
                                <div className="text-sm font-medium">{t("Content")}</div>
                                {isAdmin ? (
                                    <>
                                        <Badge variant="secondary">
                                            updated: {metaLoading ? `${t("Loading")}...` : fmtEpoch(meta?.updated_at)}
                                        </Badge>
                                        <Badge variant="secondary">
                                            length: {metaLoading ? `${t("Loading")}...` : (meta?.length ?? "-")}
                                        </Badge>
                                    </>
                                ) : (
                                    <Badge variant="outline">{t("PermissionDenied")}</Badge>
                                )}
                                {touched ? <Badge variant="outline">{t("Edit")}</Badge> : null}
                                {rawLoading ? <Badge variant="outline">{t("Loading")}...</Badge> : null}
                            </div>

                            {/* Desktop keeps actions inline; mobile actions move to a second row */}
                            <div className="hidden sm:flex items-center gap-2">
                                {isAdmin ? (
                                    <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
                                        <DialogTrigger asChild>
                                            <Button variant="secondary" size="sm">
                                                Preview Script
                                            </Button>
                                        </DialogTrigger>
                                        <DialogContent className="max-w-2xl max-h-[85vh] overflow-auto">
                                        <DialogHeader>
                                            <DialogTitle>Preview Script</DialogTitle>
                                        </DialogHeader>
                                        <div className="space-y-3">
                                            <div className="space-y-1">
                                                <label className="text-sm font-medium">workspace_slug</label>
                                                <Input
                                                    value={workspaceSlug}
                                                    placeholder="dev-a"
                                                    onChange={(e) => setWorkspaceSlug(e.target.value)}
                                                />
                                            </div>
                                            <div className="rounded-md border bg-muted/30 p-3">
                                                <div className="text-xs text-foreground/70 mb-2">URL</div>
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="text-xs font-mono break-all">
                                                        {debugData && debugDataSlug === workspaceSlug.trim() && debugData.signed_url
                                                            ? debugData.signed_url
                                                            : `http://127.0.0.1:8008/api/v1/idx/script?token=...`}
                                                    </div>
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <IconButton
                                                            icon="clipboard"
                                                            aria-label={t("Copy")}
                                                            title={t("Copy")}
                                                            onClick={async () => {
                                                                const slug = workspaceSlug.trim()
                                                                if (!slug) return
                                                                try {
                                                                    // ensure we copy a real tokenized URL
                                                                    let data = debugData
                                                                    if (!data || debugDataSlug !== slug) {
                                                                        data = await getIDXDebugToken(slug)
                                                                        setDebugData(data)
                                                                        setDebugDataSlug(slug)
                                                                    }
                                                                    await navigator.clipboard.writeText(data.signed_url)
                                                                    toast(t("Success"))
                                                                } catch (e: any) {
                                                                    console.error(e)
                                                                    toast(t("Error"), { description: t("Results.UnExpectedError") })
                                                                }
                                                            }}
                                                        />
                                                        <Dialog open={debugInfoOpen} onOpenChange={setDebugInfoOpen}>
                                                            <DialogTrigger asChild>
                                                                <IconButton icon="more" aria-label="Info" title="Info" />
                                                            </DialogTrigger>
                                                            <DialogContent className="max-w-2xl max-h-[80vh] overflow-auto">
                                                                <DialogHeader>
                                                                    <DialogTitle>Debug token response</DialogTitle>
                                                                </DialogHeader>
                                                                <div className="space-y-3">
                                                                    <div className="flex gap-2 flex-wrap">
                                                                        <Button
                                                                            disabled={debugLoading || !workspaceSlug.trim()}
                                                                            onClick={async () => {
                                                                                try {
                                                                                    setDebugLoading(true)
                                                                                    const slug = workspaceSlug.trim()
                                                                                    const data = await getIDXDebugToken(slug)
                                                                                    setDebugData(data)
                                                                                    setDebugDataSlug(slug)
                                                                                } catch (e: any) {
                                                                                    console.error(e)
                                                                                    toast(t("Error"), { description: t("Results.UnExpectedError") })
                                                                                } finally {
                                                                                    setDebugLoading(false)
                                                                                }
                                                                            }}
                                                                        >
                                                                            {debugLoading ? `${t("Loading")}...` : "Fetch"}
                                                                        </Button>
                                                                        <Button
                                                                            variant="secondary"
                                                                            disabled={!debugData}
                                                                            onClick={async () => {
                                                                                await navigator.clipboard.writeText(JSON.stringify(debugData, null, 2))
                                                                                toast(t("Success"))
                                                                            }}
                                                                        >
                                                                            {t("Copy")}
                                                                        </Button>
                                                                    </div>
                                                                    <Textarea
                                                                        value={debugData ? JSON.stringify(debugData, null, 2) : ""}
                                                                        readOnly
                                                                        placeholder="Click Fetch to load the API response..."
                                                                        className="font-mono text-xs sm:text-sm"
                                                                        style={{ height: "35vh" }}
                                                                    />
                                                                </div>
                                                                <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
                                                                    <DialogClose asChild>
                                                                        <Button variant="secondary">{t("Close")}</Button>
                                                                    </DialogClose>
                                                                </DialogFooter>
                                                            </DialogContent>
                                                        </Dialog>
                                                    </div>
                                                </div>
                                                <div className="mt-3 text-xs text-foreground/70 mb-2">curl</div>
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="text-xs font-mono break-all">
                                                        {debugData && debugDataSlug === workspaceSlug.trim() && debugData.curl
                                                            ? debugData.curl
                                                            : `curl -fsSL "http://127.0.0.1:8008/api/v1/idx/script?token=..." | sh`}
                                                    </div>
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <IconButton
                                                            icon="clipboard"
                                                            aria-label={t("Copy")}
                                                            title={t("Copy")}
                                                            onClick={async () => {
                                                                const slug = workspaceSlug.trim()
                                                                if (!slug) return
                                                                try {
                                                                    let data = debugData
                                                                    if (!data || debugDataSlug !== slug) {
                                                                        data = await getIDXDebugToken(slug)
                                                                        setDebugData(data)
                                                                        setDebugDataSlug(slug)
                                                                    }
                                                                    await navigator.clipboard.writeText(data.curl)
                                                                    toast(t("Success"))
                                                                } catch (e: any) {
                                                                    console.error(e)
                                                                    toast(t("Error"), { description: t("Results.UnExpectedError") })
                                                                }
                                                            }}
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex gap-2 flex-wrap">
                                                <Button
                                                    disabled={previewLoading || !workspaceSlug.trim()}
                                                    onClick={async () => {
                                                        try {
                                                            setPreviewLoading(true)
                                                            const slug = workspaceSlug.trim()
                                                            const [txt, dbg] = await Promise.all([
                                                                getIDXPreviewScript(slug),
                                                                getIDXDebugToken(slug),
                                                            ])
                                                            setPreviewText(txt)
                                                            setDebugData(dbg)
                                                            setDebugDataSlug(slug)
                                                        } catch (e: any) {
                                                            console.error(e)
                                                            toast(t("Error"), { description: t("Results.UnExpectedError") })
                                                        } finally {
                                                            setPreviewLoading(false)
                                                        }
                                                    }}
                                                >
                                                    {previewLoading ? `${t("Loading")}...` : "Render"}
                                                </Button>
                                                <Button
                                                    variant="secondary"
                                                    disabled={!previewText}
                                                    onClick={async () => {
                                                        await navigator.clipboard.writeText(previewText)
                                                        toast(t("Success"))
                                                    }}
                                                >
                                                    {t("Copy")}
                                                </Button>
                                            </div>
                                            <Textarea
                                                value={previewText}
                                                readOnly
                                                placeholder="Rendered script will appear here..."
                                                className="font-mono text-xs sm:text-sm"
                                                style={{ height: "35vh" }}
                                            />
                                        </div>
                                        <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
                                            <DialogClose asChild>
                                                <Button variant="secondary">{t("Close")}</Button>
                                            </DialogClose>
                                        </DialogFooter>
                                    </DialogContent>
                                    </Dialog>
                                ) : null}
                                <IconButton
                                    icon="clipboard"
                                    aria-label={t("Copy")}
                                    onClick={async () => {
                                        await navigator.clipboard.writeText(content)
                                        toast(t("Success"))
                                    }}
                                    title={t("Copy")}
                                />
                                <Button
                                    variant="secondary"
                                    size="sm"
                                    onClick={async () => {
                                        setTouched(false)
                                        await mutateRaw()
                                    }}
                                >
                                    {t("Reset")}
                                </Button>
                                {isAdmin ? (
                                    <Button
                                        size="sm"
                                        disabled={saving || (!touched && content === (rawText ?? ""))}
                                        onClick={async () => {
                                            try {
                                                setSaving(true)
                                                await putRawConfig(content)
                                                setTouched(false)
                                                await mutateRaw()
                                                await mutateMeta()
                                                toast(t("Success"))
                                            } catch (e: any) {
                                                console.error(e)
                                                toast(t("Error"), { description: t("Results.UnExpectedError") })
                                            } finally {
                                                setSaving(false)
                                            }
                                        }}
                                    >
                                        {saving ? `${t("Loading")}...` : t("Save")}
                                    </Button>
                                ) : null}
                            </div>
                        </div>

                        {/* Mobile action row */}
                        <div className="mt-3 flex flex-wrap gap-2 justify-end sm:hidden">
                            {isAdmin ? (
                                <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
                                    <DialogTrigger asChild>
                                        <Button variant="secondary" size="sm">
                                            Preview Script
                                        </Button>
                                    </DialogTrigger>
                                    <DialogContent className="max-w-2xl max-h-[85vh] overflow-auto">
                                        <DialogHeader>
                                            <DialogTitle>Preview Script</DialogTitle>
                                        </DialogHeader>
                                        <div className="space-y-3">
                                            <div className="space-y-1">
                                                <label className="text-sm font-medium">workspace_slug</label>
                                                <Input
                                                    value={workspaceSlug}
                                                    placeholder="dev-a"
                                                    onChange={(e) => setWorkspaceSlug(e.target.value)}
                                                />
                                            </div>
                                            <div className="rounded-md border bg-muted/30 p-3">
                                                <div className="text-xs text-foreground/70 mb-2">URL</div>
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="text-xs font-mono break-all">
                                                        {debugData && debugDataSlug === workspaceSlug.trim() && debugData.signed_url
                                                            ? debugData.signed_url
                                                            : `http://127.0.0.1:8008/api/v1/idx/script?token=...`}
                                                    </div>
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <IconButton
                                                            icon="clipboard"
                                                            aria-label={t("Copy")}
                                                            title={t("Copy")}
                                                            onClick={async () => {
                                                                const slug = workspaceSlug.trim()
                                                                if (!slug) return
                                                                try {
                                                                    let data = debugData
                                                                    if (!data || debugDataSlug !== slug) {
                                                                        data = await getIDXDebugToken(slug)
                                                                        setDebugData(data)
                                                                        setDebugDataSlug(slug)
                                                                    }
                                                                    await navigator.clipboard.writeText(data.signed_url)
                                                                    toast(t("Success"))
                                                                } catch (e: any) {
                                                                    console.error(e)
                                                                    toast(t("Error"), { description: t("Results.UnExpectedError") })
                                                                }
                                                            }}
                                                        />
                                                        <Dialog open={debugInfoOpen} onOpenChange={setDebugInfoOpen}>
                                                            <DialogTrigger asChild>
                                                                <IconButton icon="more" aria-label="Info" title="Info" />
                                                            </DialogTrigger>
                                                            <DialogContent className="max-w-2xl max-h-[80vh] overflow-auto">
                                                                <DialogHeader>
                                                                    <DialogTitle>Debug token response</DialogTitle>
                                                                </DialogHeader>
                                                                <div className="space-y-3">
                                                                    <div className="flex gap-2 flex-wrap">
                                                                        <Button
                                                                            disabled={debugLoading || !workspaceSlug.trim()}
                                                                            onClick={async () => {
                                                                                try {
                                                                                    setDebugLoading(true)
                                                                                    const slug = workspaceSlug.trim()
                                                                                    const data = await getIDXDebugToken(slug)
                                                                                    setDebugData(data)
                                                                                    setDebugDataSlug(slug)
                                                                                } catch (e: any) {
                                                                                    console.error(e)
                                                                                    toast(t("Error"), { description: t("Results.UnExpectedError") })
                                                                                } finally {
                                                                                    setDebugLoading(false)
                                                                                }
                                                                            }}
                                                                        >
                                                                            {debugLoading ? `${t("Loading")}...` : "Fetch"}
                                                                        </Button>
                                                                        <Button
                                                                            variant="secondary"
                                                                            disabled={!debugData}
                                                                            onClick={async () => {
                                                                                await navigator.clipboard.writeText(JSON.stringify(debugData, null, 2))
                                                                                toast(t("Success"))
                                                                            }}
                                                                        >
                                                                            {t("Copy")}
                                                                        </Button>
                                                                    </div>
                                                                    <Textarea
                                                                        value={debugData ? JSON.stringify(debugData, null, 2) : ""}
                                                                        readOnly
                                                                        placeholder="Click Fetch to load the API response..."
                                                                        className="font-mono text-xs sm:text-sm"
                                                                        style={{ height: "35vh" }}
                                                                    />
                                                                </div>
                                                                <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
                                                                    <DialogClose asChild>
                                                                        <Button variant="secondary">{t("Close")}</Button>
                                                                    </DialogClose>
                                                                </DialogFooter>
                                                            </DialogContent>
                                                        </Dialog>
                                                    </div>
                                                </div>
                                                <div className="mt-3 text-xs text-foreground/70 mb-2">curl</div>
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="text-xs font-mono break-all">
                                                        {debugData && debugDataSlug === workspaceSlug.trim() && debugData.curl
                                                            ? debugData.curl
                                                            : `curl -fsSL "http://127.0.0.1:8008/api/v1/idx/script?token=..." | sh`}
                                                    </div>
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        <IconButton
                                                            icon="clipboard"
                                                            aria-label={t("Copy")}
                                                            title={t("Copy")}
                                                            onClick={async () => {
                                                                const slug = workspaceSlug.trim()
                                                                if (!slug) return
                                                                try {
                                                                    let data = debugData
                                                                    if (!data || debugDataSlug !== slug) {
                                                                        data = await getIDXDebugToken(slug)
                                                                        setDebugData(data)
                                                                        setDebugDataSlug(slug)
                                                                    }
                                                                    await navigator.clipboard.writeText(data.curl)
                                                                    toast(t("Success"))
                                                                } catch (e: any) {
                                                                    console.error(e)
                                                                    toast(t("Error"), { description: t("Results.UnExpectedError") })
                                                                }
                                                            }}
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="flex gap-2 flex-wrap">
                                                <Button
                                                    disabled={previewLoading || !workspaceSlug.trim()}
                                                    onClick={async () => {
                                                        try {
                                                            setPreviewLoading(true)
                                                            const slug = workspaceSlug.trim()
                                                            const [txt, dbg] = await Promise.all([
                                                                getIDXPreviewScript(slug),
                                                                getIDXDebugToken(slug),
                                                            ])
                                                            setPreviewText(txt)
                                                            setDebugData(dbg)
                                                            setDebugDataSlug(slug)
                                                        } catch (e: any) {
                                                            console.error(e)
                                                            toast(t("Error"), { description: t("Results.UnExpectedError") })
                                                        } finally {
                                                            setPreviewLoading(false)
                                                        }
                                                    }}
                                                >
                                                    {previewLoading ? `${t("Loading")}...` : "Render"}
                                                </Button>
                                                <Button
                                                    variant="secondary"
                                                    disabled={!previewText}
                                                    onClick={async () => {
                                                        await navigator.clipboard.writeText(previewText)
                                                        toast(t("Success"))
                                                    }}
                                                >
                                                    {t("Copy")}
                                                </Button>
                                            </div>
                                            <Textarea
                                                value={previewText}
                                                readOnly
                                                placeholder="Rendered script will appear here..."
                                                className="font-mono text-xs sm:text-sm"
                                                style={{ height: "35vh" }}
                                            />
                                        </div>
                                        <DialogFooter className="flex-col-reverse sm:flex-row gap-2">
                                            <DialogClose asChild>
                                                <Button variant="secondary">{t("Close")}</Button>
                                            </DialogClose>
                                        </DialogFooter>
                                    </DialogContent>
                                </Dialog>
                            ) : null}
                            <Button
                                variant="secondary"
                                size="sm"
                                onClick={async () => {
                                    setTouched(false)
                                    await mutateRaw()
                                }}
                            >
                                {t("Reset")}
                            </Button>
                            {isAdmin ? (
                                <Button
                                    size="sm"
                                    disabled={saving || (!touched && content === (rawText ?? ""))}
                                    onClick={async () => {
                                        try {
                                            setSaving(true)
                                            await putRawConfig(content)
                                            setTouched(false)
                                            await mutateRaw()
                                            await mutateMeta()
                                            toast(t("Success"))
                                        } catch (e: any) {
                                            console.error(e)
                                            toast(t("Error"), { description: t("Results.UnExpectedError") })
                                        } finally {
                                            setSaving(false)
                                        }
                                    }}
                                >
                                    {saving ? `${t("Loading")}...` : t("Save")}
                                </Button>
                            ) : null}
                            <IconButton
                                icon="clipboard"
                                aria-label={t("Copy")}
                                onClick={async () => {
                                    await navigator.clipboard.writeText(content)
                                    toast(t("Success"))
                                }}
                                title={t("Copy")}
                            />
                        </div>
                    </div>

                    <div className="p-3 sm:p-4 flex-1 min-h-0">
                        <Textarea
                            value={content}
                            placeholder="raw config..."
                            readOnly={!isAdmin}
                            className="resize-none font-mono text-xs sm:text-sm leading-5"
                            style={{ height: "calc(100vh - 420px)" }}
                            onChange={(e) => {
                                if (!isAdmin) return
                                setTouched(true)
                                setContent(e.target.value)
                            }}
                        />
                        {!isAdmin ? (
                            <div className="mt-2 text-xs text-foreground/60">
                                Tip: node có thể lấy config bằng lệnh curl ở trên.
                            </div>
                        ) : null}
                    </div>
                </div>
            </div>
        </div>
    )
}

