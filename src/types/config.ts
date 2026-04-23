export type ConfigPermKey = "read_meta" | "read_vars" | "write" | "delete"

export interface ModelNodeConfig {
    id: number
    name: string
    template_id: number
    enabled: boolean
    created_by?: number
    detected_vars?: string
    vars_override?: Record<string, any>
    created_at?: number | string
    updated_at?: number | string
    [key: string]: any
}

export interface ModelNodeConfigACL {
    id?: number
    config_id: number
    user_id: number
    perm_mask: number
    [key: string]: any
}

