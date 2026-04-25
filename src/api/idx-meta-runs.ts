import { FetcherMethod, fetcher } from "@/api/api"

export type IdxMetaRunStatus = "skipped" | "dispatched" | "fetched" | "success" | "failed"

export type IdxMetaRun = {
    id: number
    server_id: number
    workspace_slug: string
    boot_time: number

    assignment_id?: number
    target_type?: string
    priority?: number
    config_id?: number
    template_id?: number

    status: IdxMetaRunStatus
    successful?: boolean

    command?: string
    output?: string
    error?: string

    dispatched_at: string
    fetched_at: string
    finished_at: string

    created_at: string
    updated_at: string
}

export type ListIdxMetaRunsQuery = {
    workspace_slug?: string
    server_id?: number
    status?: IdxMetaRunStatus | ""
    from?: number
    to?: number
    limit?: number
    offset?: number
}

export const listIdxMetaRuns = async (q: ListIdxMetaRunsQuery): Promise<IdxMetaRun[]> => {
    const params: Record<string, any> = {}
    if (q.workspace_slug) params.workspace_slug = q.workspace_slug
    if (typeof q.server_id === "number") params.server_id = q.server_id
    if (q.status) params.status = q.status
    if (typeof q.from === "number") params.from = q.from
    if (typeof q.to === "number") params.to = q.to
    if (typeof q.limit === "number") params.limit = q.limit
    if (typeof q.offset === "number") params.offset = q.offset
    return fetcher<IdxMetaRun[]>(FetcherMethod.GET, "/api/v1/idx/meta-runs", params)
}

export const latestIdxMetaRun = async (q: { workspace_slug?: string; server_id?: number }): Promise<IdxMetaRun> => {
    const params: Record<string, any> = {}
    if (q.workspace_slug) params.workspace_slug = q.workspace_slug
    if (typeof q.server_id === "number") params.server_id = q.server_id
    return fetcher<IdxMetaRun>(FetcherMethod.GET, "/api/v1/idx/meta-runs/latest", params)
}

export const getIdxMetaRun = async (id: number): Promise<IdxMetaRun> => {
    return fetcher<IdxMetaRun>(FetcherMethod.GET, `/api/v1/idx/meta-runs/${id}`, null)
}

