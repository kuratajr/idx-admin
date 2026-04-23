export type NodeConfigTargetType = "server" | "group" | "tag"

export interface ModelNodeConfigAssignment {
    id: number
    batch_id?: string
    config_id: number
    target_type: NodeConfigTargetType
    server_id?: number
    group_id?: number
    tag_name?: string
    priority: number
    enabled: boolean
    created_by?: number
    created_at?: number | string
    updated_at?: number | string
    [key: string]: any
}

export interface ModelNodeConfigAssignmentBatch {
    batch_id: string
    count: number
    config_id: number
    priority: number
    enabled: boolean
    updated_at?: number | string
    created_at?: number | string
    [key: string]: any
}

