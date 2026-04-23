import { FetcherMethod, fetcher } from "@/api/api"
import type { ModelTemplate, ModelTemplateACL } from "@/types"

export const createTemplate = async (data: Partial<ModelTemplate>): Promise<ModelTemplate> => {
    return fetcher<ModelTemplate>(FetcherMethod.POST, "/api/v1/templates", data)
}

export const updateTemplate = async (
    id: number,
    data: Partial<ModelTemplate>,
): Promise<ModelTemplate> => {
    return fetcher<ModelTemplate>(FetcherMethod.PATCH, `/api/v1/templates/${id}`, data)
}

export const deleteTemplate = async (id: number): Promise<void> => {
    return fetcher<void>(FetcherMethod.DELETE, `/api/v1/templates/${id}`, null)
}

export const deleteTemplates = async (ids: number[]): Promise<void> => {
    for (const id of ids) {
        // server API is single-delete; do sequential batch for UI parity
        await deleteTemplate(id)
    }
}

export const getTemplate = async (id: number): Promise<ModelTemplate> => {
    return fetcher<ModelTemplate>(FetcherMethod.GET, `/api/v1/templates/${id}`, null)
}

export const getTemplateACL = async (id: number): Promise<ModelTemplateACL[] | any> => {
    return fetcher<ModelTemplateACL[] | any>(FetcherMethod.GET, `/api/v1/templates/${id}/acl`, null)
}

export const putTemplateACL = async (
    templateId: number,
    userId: number,
    body:
        | { perm_mask: number }
        | { read_meta: boolean; read_raw: boolean; write: boolean; delete: boolean },
): Promise<void> => {
    return fetcher<void>(FetcherMethod.PUT, `/api/v1/templates/${templateId}/acl/${userId}`, body)
}

export const deleteTemplateACL = async (templateId: number, userId: number): Promise<void> => {
    return fetcher<void>(FetcherMethod.DELETE, `/api/v1/templates/${templateId}/acl/${userId}`, null)
}

export const getTemplateRaw = async (id: number): Promise<string> => {
    const resp = await fetch(`/api/v1/templates/${id}/raw`, {
        method: "GET",
    })
    if (!resp.ok) {
        throw new Error(resp.statusText)
    }
    return resp.text()
}

