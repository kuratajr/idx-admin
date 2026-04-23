import { FetcherMethod, fetcher } from "@/api/api"
import type { ModelNodeConfig, ModelNodeConfigACL } from "@/types"

export const getConfigs = async (): Promise<ModelNodeConfig[]> => {
    return fetcher<ModelNodeConfig[]>(FetcherMethod.GET, "/api/v1/configs", null)
}

export const getConfig = async (id: number): Promise<ModelNodeConfig> => {
    return fetcher<ModelNodeConfig>(FetcherMethod.GET, `/api/v1/configs/${id}`, null)
}

export const createConfig = async (data: {
    name: string
    template_id: number
    vars_override: Record<string, any>
    enabled?: boolean
}): Promise<ModelNodeConfig> => {
    return fetcher<ModelNodeConfig>(FetcherMethod.POST, "/api/v1/configs", data)
}

export const updateConfig = async (
    id: number,
    data: Partial<{
        name: string
        template_id: number
        vars_override: Record<string, any>
        enabled: boolean
    }>,
): Promise<ModelNodeConfig> => {
    return fetcher<ModelNodeConfig>(FetcherMethod.PATCH, `/api/v1/configs/${id}`, data)
}

export const deleteConfig = async (id: number): Promise<void> => {
    return fetcher<void>(FetcherMethod.DELETE, `/api/v1/configs/${id}`, null)
}

export const deleteConfigs = async (ids: number[]): Promise<void> => {
    for (const id of ids) await deleteConfig(id)
}

export const getConfigACL = async (id: number): Promise<ModelNodeConfigACL[]> => {
    return fetcher<ModelNodeConfigACL[]>(FetcherMethod.GET, `/api/v1/configs/${id}/acl`, null)
}

export const putConfigACL = async (
    configId: number,
    userId: number,
    body:
        | { perm_mask: number }
        | { read_meta: boolean; read_vars: boolean; write: boolean; delete: boolean },
): Promise<void> => {
    return fetcher<void>(FetcherMethod.PUT, `/api/v1/configs/${configId}/acl/${userId}`, body)
}

export const deleteConfigACL = async (configId: number, userId: number): Promise<void> => {
    return fetcher<void>(FetcherMethod.DELETE, `/api/v1/configs/${configId}/acl/${userId}`, null)
}

