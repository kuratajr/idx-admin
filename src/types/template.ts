export type TemplatePermKey = "read_meta" | "read_raw" | "write" | "delete"

export interface ModelTemplate {
    id: number
    name?: string
    type?: string
    content_raw?: string
    vars_schema?: string
    detected_vars?: string
    title?: string
    updated_at?: string
    created_at?: string
    /** Server may return additional fields; keep it flexible. */
    [key: string]: any
}

export interface ModelTemplateACL {
    template_id: number
    user_id: number
    perm_mask: number
    read_meta?: boolean
    read_raw?: boolean
    write?: boolean
    delete?: boolean
    [key: string]: any
}

