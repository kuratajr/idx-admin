export const getIDXPreviewScript = async (workspaceSlug: string): Promise<string> => {
    const slug = workspaceSlug.trim()
    const url = `/api/v1/idx/preview-script?workspace_slug=${encodeURIComponent(slug)}`
    const resp = await fetch(url, { method: "GET" })
    if (!resp.ok) throw new Error(resp.statusText)
    return resp.text()
}

export type IdxDebugTokenResponse = {
    workspace_slug: string
    server_id: number
    boot_time: number
    expires_at: number
    token: string
    signed_url: string
    curl: string
}

export const getIDXDebugToken = async (workspaceSlug: string): Promise<IdxDebugTokenResponse> => {
    const slug = workspaceSlug.trim()
    const url = `/api/v1/idx/debug-token?workspace_slug=${encodeURIComponent(slug)}`
    const resp = await fetch(url, { method: "GET" })
    if (!resp.ok) throw new Error(resp.statusText)
    const body = await resp.json()
    // Most dashboard APIs wrap data in { success, error, data }.
    if (body && typeof body === "object" && "success" in body && "data" in body) {
        if (!(body as any).success) throw new Error((body as any).error || "Request failed")
        return (body as any).data as IdxDebugTokenResponse
    }
    // Fallback for endpoints that return raw object.
    return body as IdxDebugTokenResponse
}

