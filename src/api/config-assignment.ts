import { FetcherMethod, fetcher } from "@/api/api"
import type { ModelNodeConfigAssignment, ModelNodeConfigAssignmentBatch, NodeConfigTargetType } from "@/types"

export const getConfigAssignments = async (query?: {
    target_type?: NodeConfigTargetType
    config_id?: number
    server_id?: number
    group_id?: number
    tag_name?: string
}): Promise<ModelNodeConfigAssignment[]> => {
    return fetcher<ModelNodeConfigAssignment[]>(FetcherMethod.GET, "/api/v1/config-assignments", query)
}

export const getConfigAssignmentBatches = async (): Promise<ModelNodeConfigAssignmentBatch[]> => {
    return fetcher<ModelNodeConfigAssignmentBatch[]>(FetcherMethod.GET, "/api/v1/config-assignment-batches", null)
}

export const getConfigAssignmentBatchDetail = async (batchId: string): Promise<ModelNodeConfigAssignment[]> => {
    return fetcher<ModelNodeConfigAssignment[]>(
        FetcherMethod.GET,
        `/api/v1/config-assignment-batches/${encodeURIComponent(batchId)}`,
        null,
    )
}

export const createConfigAssignment = async (data: {
    config_id: number
    target_type: NodeConfigTargetType
    server_id?: number
    group_id?: number
    tag_name?: string
    priority?: number
    enabled?: boolean
}): Promise<ModelNodeConfigAssignment> => {
    return fetcher<ModelNodeConfigAssignment>(FetcherMethod.POST, "/api/v1/config-assignments", data)
}

export const createConfigAssignmentsBulk = async (data: {
    config_id: number
    servers?: number[]
    groups?: number[]
    tags?: string[]
    priority?: number
    enabled?: boolean
}): Promise<void> => {
    return fetcher<void>(FetcherMethod.POST, "/api/v1/config-assignments/bulk", data)
}

export const updateConfigAssignment = async (
    id: number,
    data: Partial<{
        priority: number
        enabled: boolean
        tag_name: string
    }>,
): Promise<ModelNodeConfigAssignment> => {
    return fetcher<ModelNodeConfigAssignment>(FetcherMethod.PATCH, `/api/v1/config-assignments/${id}`, data)
}

export const deleteConfigAssignment = async (id: number): Promise<void> => {
    return fetcher<void>(FetcherMethod.DELETE, `/api/v1/config-assignments/${id}`, null)
}

export const deleteConfigAssignments = async (ids: number[]): Promise<void> => {
    for (const id of ids) await deleteConfigAssignment(id)
}

export const getEffectiveConfigAssignment = async (query: {
    server_id?: number
    group_id?: number
    tag_name?: string
}): Promise<ModelNodeConfigAssignment> => {
    return fetcher<ModelNodeConfigAssignment>(
        FetcherMethod.GET,
        "/api/v1/config-assignments/effective",
        query,
    )
}

