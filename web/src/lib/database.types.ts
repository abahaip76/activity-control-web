export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      access_assignments: {
        Row: {
          created_at: string
          granted_by: string | null
          id: string
          org_unit_id: string | null
          personnel_id: string
          role: Database["public"]["Enums"]["app_role"]
          valid_from: string
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          granted_by?: string | null
          id?: string
          org_unit_id?: string | null
          personnel_id: string
          role: Database["public"]["Enums"]["app_role"]
          valid_from?: string
          valid_to?: string | null
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          id?: string
          org_unit_id?: string | null
          personnel_id?: string
          role?: Database["public"]["Enums"]["app_role"]
          valid_from?: string
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "access_assignments_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "access_assignments_org_unit_id_fkey"
            columns: ["org_unit_id"]
            isOneToOne: false
            referencedRelation: "org_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "access_assignments_personnel_id_fkey"
            columns: ["personnel_id"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
        ]
      }
      assets: {
        Row: {
          code: string
          created_at: string
          id: string
          msn: string | null
          notes: string | null
          type: Database["public"]["Enums"]["asset_type"]
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          msn?: string | null
          notes?: string | null
          type?: Database["public"]["Enums"]["asset_type"]
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          msn?: string | null
          notes?: string | null
          type?: Database["public"]["Enums"]["asset_type"]
        }
        Relationships: []
      }
      attachments: {
        Row: {
          created_at: string
          entity_id: string
          entity_table: string
          external_url: string | null
          file_name: string
          id: string
          mime_type: string | null
          notion_key: string | null
          size_bytes: number | null
          storage_path: string | null
          uploaded_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_id: string
          entity_table: string
          external_url?: string | null
          file_name: string
          id?: string
          mime_type?: string | null
          notion_key?: string | null
          size_bytes?: number | null
          storage_path?: string | null
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          entity_id?: string
          entity_table?: string
          external_url?: string | null
          file_name?: string
          id?: string
          mime_type?: string | null
          notion_key?: string | null
          size_bytes?: number | null
          storage_path?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attachments_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          at: string
          changed: NonNullable<Json>
          id: number
          record_id: string
          table_name: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          at?: string
          changed: NonNullable<Json>
          id?: never
          record_id: string
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          at?: string
          changed?: NonNullable<Json>
          id?: never
          record_id?: string
          table_name?: string
        }
        Relationships: []
      }
      billings: {
        Row: {
          billed_revenue: number | null
          billing_period_end: string | null
          billing_period_start: string | null
          created_at: string
          cssm: string | null
          description: string
          estimated_revenue: number | null
          id: string
          mh_rate_cogs: number | null
          notion_id: string | null
          proposed_cogs: number | null
          remarks: string | null
          so_number: string | null
          status: Database["public"]["Enums"]["billing_status"]
          work_item_id: string | null
        }
        ComputedFields: never
        Insert: {
          billed_revenue?: number | null
          billing_period_end?: string | null
          billing_period_start?: string | null
          created_at?: string
          cssm?: string | null
          description: string
          estimated_revenue?: number | null
          id?: string
          mh_rate_cogs?: number | null
          notion_id?: string | null
          proposed_cogs?: number | null
          remarks?: string | null
          so_number?: string | null
          status?: Database["public"]["Enums"]["billing_status"]
          work_item_id?: string | null
        }
        Update: {
          billed_revenue?: number | null
          billing_period_end?: string | null
          billing_period_start?: string | null
          created_at?: string
          cssm?: string | null
          description?: string
          estimated_revenue?: number | null
          id?: string
          mh_rate_cogs?: number | null
          notion_id?: string | null
          proposed_cogs?: number | null
          remarks?: string | null
          so_number?: string | null
          status?: Database["public"]["Enums"]["billing_status"]
          work_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "billings_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_mh"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "billings_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_progress"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "billings_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
        ]
      }
      categories: {
        Row: {
          created_at: string
          id: string
          name: string
          notion_id: string | null
          standard_mh: number | null
          standard_tat_days: number | null
          weight: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          notion_id?: string | null
          standard_mh?: number | null
          standard_tat_days?: number | null
          weight?: number | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          notion_id?: string | null
          standard_mh?: number | null
          standard_tat_days?: number | null
          weight?: number | null
        }
        Relationships: []
      }
      checklist_items: {
        Row: {
          asset_id: string | null
          checklist_category: string | null
          checklist_group: string | null
          code: string | null
          created_at: string
          date_provided: string | null
          id: string
          instructions: string | null
          notion_id: string | null
          provided: boolean
          remarks: string | null
          required: boolean
          status: Database["public"]["Enums"]["checklist_status"]
          task_id: string | null
          template_id: string | null
          title: string
          uic: string | null
          work_item_id: string | null
        }
        ComputedFields: never
        Insert: {
          asset_id?: string | null
          checklist_category?: string | null
          checklist_group?: string | null
          code?: string | null
          created_at?: string
          date_provided?: string | null
          id?: string
          instructions?: string | null
          notion_id?: string | null
          provided?: boolean
          remarks?: string | null
          required?: boolean
          status?: Database["public"]["Enums"]["checklist_status"]
          task_id?: string | null
          template_id?: string | null
          title: string
          uic?: string | null
          work_item_id?: string | null
        }
        Update: {
          asset_id?: string | null
          checklist_category?: string | null
          checklist_group?: string | null
          code?: string | null
          created_at?: string
          date_provided?: string | null
          id?: string
          instructions?: string | null
          notion_id?: string | null
          provided?: boolean
          remarks?: string | null
          required?: boolean
          status?: Database["public"]["Enums"]["checklist_status"]
          task_id?: string | null
          template_id?: string | null
          title?: string
          uic?: string | null
          work_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "checklist_items_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_items_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_items_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "v_task_time"
            referencedColumns: ["task_id"]
          },
          {
            foreignKeyName: "checklist_items_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "checklist_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checklist_items_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_mh"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "checklist_items_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_progress"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "checklist_items_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
        ]
      }
      checklist_templates: {
        Row: {
          category_id: string | null
          checklist_category: string | null
          checklist_group: string | null
          code: string | null
          id: string
          instructions: string | null
          notion_id: string | null
          priority: string | null
          title: string
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          checklist_category?: string | null
          checklist_group?: string | null
          code?: string | null
          id?: string
          instructions?: string | null
          notion_id?: string | null
          priority?: string | null
          title: string
        }
        Update: {
          category_id?: string | null
          checklist_category?: string | null
          checklist_group?: string | null
          code?: string | null
          id?: string
          instructions?: string | null
          notion_id?: string | null
          priority?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "checklist_templates_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          code: string | null
          created_at: string
          id: string
          name: string
          notion_id: string | null
        }
        ComputedFields: never
        Insert: {
          code?: string | null
          created_at?: string
          id?: string
          name: string
          notion_id?: string | null
        }
        Update: {
          code?: string | null
          created_at?: string
          id?: string
          name?: string
          notion_id?: string | null
        }
        Relationships: []
      }
      finding_checklist_items: {
        Row: {
          checklist_item_id: string
          finding_id: string
        }
        ComputedFields: never
        Insert: {
          checklist_item_id: string
          finding_id: string
        }
        Update: {
          checklist_item_id?: string
          finding_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "finding_checklist_items_checklist_item_id_fkey"
            columns: ["checklist_item_id"]
            isOneToOne: false
            referencedRelation: "checklist_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "finding_checklist_items_finding_id_fkey"
            columns: ["finding_id"]
            isOneToOne: false
            referencedRelation: "internal_findings"
            referencedColumns: ["id"]
          },
        ]
      }
      ideas: {
        Row: {
          archived: boolean
          created_at: string
          created_on: string | null
          id: string
          idea: string
          notion_id: string | null
          status: string
          submitted_by: string | null
          tags: string[]
          task_id: string | null
          topics: string[]
        }
        ComputedFields: never
        Insert: {
          archived?: boolean
          created_at?: string
          created_on?: string | null
          id?: string
          idea: string
          notion_id?: string | null
          status?: string
          submitted_by?: string | null
          tags?: string[]
          task_id?: string | null
          topics?: string[]
        }
        Update: {
          archived?: boolean
          created_at?: string
          created_on?: string | null
          id?: string
          idea?: string
          notion_id?: string | null
          status?: string
          submitted_by?: string | null
          tags?: string[]
          task_id?: string | null
          topics?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "ideas_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ideas_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ideas_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "v_task_time"
            referencedColumns: ["task_id"]
          },
        ]
      }
      internal_findings: {
        Row: {
          created_at: string
          finding: string
          follow_up: string | null
          found_by: string | null
          id: string
          notion_id: string | null
          status: Database["public"]["Enums"]["finding_status"]
          uic: string | null
          work_item_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          finding: string
          follow_up?: string | null
          found_by?: string | null
          id?: string
          notion_id?: string | null
          status?: Database["public"]["Enums"]["finding_status"]
          uic?: string | null
          work_item_id?: string | null
        }
        Update: {
          created_at?: string
          finding?: string
          follow_up?: string | null
          found_by?: string | null
          id?: string
          notion_id?: string | null
          status?: Database["public"]["Enums"]["finding_status"]
          uic?: string | null
          work_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "internal_findings_found_by_fkey"
            columns: ["found_by"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "internal_findings_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_mh"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "internal_findings_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_progress"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "internal_findings_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
        ]
      }
      library_items: {
        Row: {
          body_md: string | null
          categories: string[]
          created_at: string
          description: string | null
          id: string
          name: string
          notion_id: string | null
          submitted_by: string | null
          tags: string[]
        }
        ComputedFields: never
        Insert: {
          body_md?: string | null
          categories?: string[]
          created_at?: string
          description?: string | null
          id?: string
          name: string
          notion_id?: string | null
          submitted_by?: string | null
          tags?: string[]
        }
        Update: {
          body_md?: string | null
          categories?: string[]
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          notion_id?: string | null
          submitted_by?: string | null
          tags?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "library_items_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
        ]
      }
      library_work_items: {
        Row: {
          library_item_id: string
          work_item_id: string
        }
        ComputedFields: never
        Insert: {
          library_item_id: string
          work_item_id: string
        }
        Update: {
          library_item_id?: string
          work_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "library_work_items_library_item_id_fkey"
            columns: ["library_item_id"]
            isOneToOne: false
            referencedRelation: "library_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "library_work_items_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_mh"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "library_work_items_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_progress"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "library_work_items_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
        ]
      }
      milestone_dependencies: {
        Row: {
          blocked_id: string
          blocking_id: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocking_id: string
        }
        Update: {
          blocked_id?: string
          blocking_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "milestone_dependencies_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "milestone_dependencies_blocking_id_fkey"
            columns: ["blocking_id"]
            isOneToOne: false
            referencedRelation: "milestones"
            referencedColumns: ["id"]
          },
        ]
      }
      milestone_tasks: {
        Row: {
          milestone_id: string
          task_id: string
        }
        ComputedFields: never
        Insert: {
          milestone_id: string
          task_id: string
        }
        Update: {
          milestone_id?: string
          task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "milestone_tasks_milestone_id_fkey"
            columns: ["milestone_id"]
            isOneToOne: false
            referencedRelation: "milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "milestone_tasks_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "milestone_tasks_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "v_task_time"
            referencedColumns: ["task_id"]
          },
        ]
      }
      milestones: {
        Row: {
          actual_date: string | null
          created_at: string
          id: string
          name: string
          notion_id: string | null
          parent_id: string | null
          plan_end: string | null
          plan_start: string | null
          seq_no: number | null
          status: Database["public"]["Enums"]["milestone_status"]
          uic: string[]
          work_item_id: string | null
        }
        ComputedFields: never
        Insert: {
          actual_date?: string | null
          created_at?: string
          id?: string
          name: string
          notion_id?: string | null
          parent_id?: string | null
          plan_end?: string | null
          plan_start?: string | null
          seq_no?: number | null
          status?: Database["public"]["Enums"]["milestone_status"]
          uic?: string[]
          work_item_id?: string | null
        }
        Update: {
          actual_date?: string | null
          created_at?: string
          id?: string
          name?: string
          notion_id?: string | null
          parent_id?: string | null
          plan_end?: string | null
          plan_start?: string | null
          seq_no?: number | null
          status?: Database["public"]["Enums"]["milestone_status"]
          uic?: string[]
          work_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "milestones_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "milestones"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "milestones_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_mh"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "milestones_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_progress"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "milestones_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
        ]
      }
      note_links: {
        Row: {
          id: string
          note_id: string
          pica_id: string | null
          task_id: string | null
          work_item_id: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          note_id: string
          pica_id?: string | null
          task_id?: string | null
          work_item_id?: string | null
        }
        Update: {
          id?: string
          note_id?: string
          pica_id?: string | null
          task_id?: string | null
          work_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "note_links_note_id_fkey"
            columns: ["note_id"]
            isOneToOne: false
            referencedRelation: "notes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "note_links_pica_id_fkey"
            columns: ["pica_id"]
            isOneToOne: false
            referencedRelation: "pica"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "note_links_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "note_links_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "v_task_time"
            referencedColumns: ["task_id"]
          },
          {
            foreignKeyName: "note_links_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_mh"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "note_links_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_progress"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "note_links_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
        ]
      }
      notes: {
        Row: {
          body_md: string | null
          category: Database["public"]["Enums"]["note_category"] | null
          created_at: string
          created_by: string | null
          follow_up: string | null
          id: string
          meeting_place: string | null
          note_date: string | null
          notion_id: string | null
          org_unit_id: string | null
          remarks: string | null
          source: string
          subject: string
          tags: string[]
          uic: string[]
          visibility: string
        }
        ComputedFields: never
        Insert: {
          body_md?: string | null
          category?: Database["public"]["Enums"]["note_category"] | null
          created_at?: string
          created_by?: string | null
          follow_up?: string | null
          id?: string
          meeting_place?: string | null
          note_date?: string | null
          notion_id?: string | null
          org_unit_id?: string | null
          remarks?: string | null
          source?: string
          subject: string
          tags?: string[]
          uic?: string[]
          visibility?: string
        }
        Update: {
          body_md?: string | null
          category?: Database["public"]["Enums"]["note_category"] | null
          created_at?: string
          created_by?: string | null
          follow_up?: string | null
          id?: string
          meeting_place?: string | null
          note_date?: string | null
          notion_id?: string | null
          org_unit_id?: string | null
          remarks?: string | null
          source?: string
          subject?: string
          tags?: string[]
          uic?: string[]
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "notes_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notes_org_unit_id_fkey"
            columns: ["org_unit_id"]
            isOneToOne: false
            referencedRelation: "org_units"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_outbox: {
        Row: {
          assigned_by: string | null
          attempts: number
          created_at: string
          dedupe_key: string
          entity_id: string
          entity_table: string
          event: string
          id: string
          last_error: string | null
          payload: NonNullable<Json>
          recipient_email: string | null
          recipient_personnel_id: string
          sent_at: string | null
          status: Database["public"]["Enums"]["notification_state"]
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          attempts?: number
          created_at?: string
          dedupe_key: string
          entity_id: string
          entity_table: string
          event: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          recipient_email?: string | null
          recipient_personnel_id: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["notification_state"]
        }
        Update: {
          assigned_by?: string | null
          attempts?: number
          created_at?: string
          dedupe_key?: string
          entity_id?: string
          entity_table?: string
          event?: string
          id?: string
          last_error?: string | null
          payload?: NonNullable<Json>
          recipient_email?: string | null
          recipient_personnel_id?: string
          sent_at?: string | null
          status?: Database["public"]["Enums"]["notification_state"]
        }
        Relationships: [
          {
            foreignKeyName: "notification_outbox_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notification_outbox_recipient_personnel_id_fkey"
            columns: ["recipient_personnel_id"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
        ]
      }
      notion_person_map: {
        Row: {
          notion_user_id: string
          personnel_id: string
        }
        ComputedFields: never
        Insert: {
          notion_user_id: string
          personnel_id: string
        }
        Update: {
          notion_user_id?: string
          personnel_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notion_person_map_personnel_id_fkey"
            columns: ["personnel_id"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
        ]
      }
      org_units: {
        Row: {
          code: string
          created_at: string
          id: string
          is_active: boolean
          level: Database["public"]["Enums"]["org_level"]
          name: string
          parent_id: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          is_active?: boolean
          level: Database["public"]["Enums"]["org_level"]
          name: string
          parent_id?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          is_active?: boolean
          level?: Database["public"]["Enums"]["org_level"]
          name?: string
          parent_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "org_units_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "org_units"
            referencedColumns: ["id"]
          },
        ]
      }
      personnel: {
        Row: {
          created_at: string
          full_name: string
          id: string
          is_active: boolean
          legacy_department: string | null
          legacy_division: string | null
          nick_name: string | null
          nopeg: string | null
          notion_id: string | null
          office_email: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          full_name: string
          id?: string
          is_active?: boolean
          legacy_department?: string | null
          legacy_division?: string | null
          nick_name?: string | null
          nopeg?: string | null
          notion_id?: string | null
          office_email?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          full_name?: string
          id?: string
          is_active?: boolean
          legacy_department?: string | null
          legacy_division?: string | null
          nick_name?: string | null
          nopeg?: string | null
          notion_id?: string | null
          office_email?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      pica: {
        Row: {
          asset_text: string | null
          ata: string | null
          category: string | null
          closed_date: string | null
          component: string | null
          created_at: string
          created_by: string | null
          document_number: string | null
          due_date: string | null
          follow_up_action: string | null
          highlight: boolean
          id: string
          issue_agenda: string | null
          lessor_comments: string | null
          link: string | null
          notes: string | null
          notion_id: string | null
          operator_comments: string | null
          part_number: string | null
          pic_uic: string | null
          problem_description: string
          raised_date: string | null
          seq_no: number | null
          serial_number: string | null
          status: Database["public"]["Enums"]["pica_status"]
          tags: string[]
        }
        ComputedFields: never
        Insert: {
          asset_text?: string | null
          ata?: string | null
          category?: string | null
          closed_date?: string | null
          component?: string | null
          created_at?: string
          created_by?: string | null
          document_number?: string | null
          due_date?: string | null
          follow_up_action?: string | null
          highlight?: boolean
          id?: string
          issue_agenda?: string | null
          lessor_comments?: string | null
          link?: string | null
          notes?: string | null
          notion_id?: string | null
          operator_comments?: string | null
          part_number?: string | null
          pic_uic?: string | null
          problem_description: string
          raised_date?: string | null
          seq_no?: number | null
          serial_number?: string | null
          status?: Database["public"]["Enums"]["pica_status"]
          tags?: string[]
        }
        Update: {
          asset_text?: string | null
          ata?: string | null
          category?: string | null
          closed_date?: string | null
          component?: string | null
          created_at?: string
          created_by?: string | null
          document_number?: string | null
          due_date?: string | null
          follow_up_action?: string | null
          highlight?: boolean
          id?: string
          issue_agenda?: string | null
          lessor_comments?: string | null
          link?: string | null
          notes?: string | null
          notion_id?: string | null
          operator_comments?: string | null
          part_number?: string | null
          pic_uic?: string | null
          problem_description?: string
          raised_date?: string | null
          seq_no?: number | null
          serial_number?: string | null
          status?: Database["public"]["Enums"]["pica_status"]
          tags?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "pica_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
        ]
      }
      pica_work_items: {
        Row: {
          pica_id: string
          work_item_id: string
        }
        ComputedFields: never
        Insert: {
          pica_id: string
          work_item_id: string
        }
        Update: {
          pica_id?: string
          work_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pica_work_items_pica_id_fkey"
            columns: ["pica_id"]
            isOneToOne: false
            referencedRelation: "pica"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pica_work_items_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_mh"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "pica_work_items_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_progress"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "pica_work_items_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
        ]
      }
      pomodoro_settings: {
        Row: {
          break_minutes: number
          enabled: boolean
          focus_minutes: number
          personnel_id: string
        }
        ComputedFields: never
        Insert: {
          break_minutes?: number
          enabled?: boolean
          focus_minutes?: number
          personnel_id: string
        }
        Update: {
          break_minutes?: number
          enabled?: boolean
          focus_minutes?: number
          personnel_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pomodoro_settings_personnel_id_fkey"
            columns: ["personnel_id"]
            isOneToOne: true
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
        ]
      }
      progress_reports: {
        Row: {
          created_at: string
          created_by: string | null
          effort: number | null
          id: string
          load_index: number | null
          mh_last_7d: number | null
          note: string | null
          notion_id: string | null
          progress: number | null
          report_date: string
          total_mh: number | null
          work_item_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          effort?: number | null
          id?: string
          load_index?: number | null
          mh_last_7d?: number | null
          note?: string | null
          notion_id?: string | null
          progress?: number | null
          report_date: string
          total_mh?: number | null
          work_item_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          effort?: number | null
          id?: string
          load_index?: number | null
          mh_last_7d?: number | null
          note?: string | null
          notion_id?: string | null
          progress?: number | null
          report_date?: string
          total_mh?: number | null
          work_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "progress_reports_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "progress_reports_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_mh"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "progress_reports_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_progress"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "progress_reports_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
        ]
      }
      standard_versions: {
        Row: {
          created_at: string
          id: string
          standard_mh: number
          standard_tat_days: number | null
          valid_from: string
          version: number
          work_standard_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          standard_mh: number
          standard_tat_days?: number | null
          valid_from?: string
          version: number
          work_standard_id: string
        }
        Update: {
          created_at?: string
          id?: string
          standard_mh?: number
          standard_tat_days?: number | null
          valid_from?: string
          version?: number
          work_standard_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "standard_versions_work_standard_id_fkey"
            columns: ["work_standard_id"]
            isOneToOne: false
            referencedRelation: "work_standards"
            referencedColumns: ["id"]
          },
        ]
      }
      task_dependencies: {
        Row: {
          blocked_task_id: string
          blocking_task_id: string
        }
        ComputedFields: never
        Insert: {
          blocked_task_id: string
          blocking_task_id: string
        }
        Update: {
          blocked_task_id?: string
          blocking_task_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_dependencies_blocked_task_id_fkey"
            columns: ["blocked_task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_dependencies_blocked_task_id_fkey"
            columns: ["blocked_task_id"]
            isOneToOne: false
            referencedRelation: "v_task_time"
            referencedColumns: ["task_id"]
          },
          {
            foreignKeyName: "task_dependencies_blocking_task_id_fkey"
            columns: ["blocking_task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_dependencies_blocking_task_id_fkey"
            columns: ["blocking_task_id"]
            isOneToOne: false
            referencedRelation: "v_task_time"
            referencedColumns: ["task_id"]
          },
        ]
      }
      task_requests: {
        Row: {
          created_at: string
          created_task_id: string | null
          id: string
          note: string | null
          proposed_name: string
          proposed_parent_id: string | null
          proposed_pic_id: string | null
          proposed_task_end: string | null
          proposed_task_start: string | null
          proposed_weight: number | null
          requested_by: string
          review_note: string | null
          reviewed_at: string | null
          reviewer_id: string | null
          status: Database["public"]["Enums"]["task_request_status"]
          submitted_at: string | null
          version: number
          work_item_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_task_id?: string | null
          id?: string
          note?: string | null
          proposed_name: string
          proposed_parent_id?: string | null
          proposed_pic_id?: string | null
          proposed_task_end?: string | null
          proposed_task_start?: string | null
          proposed_weight?: number | null
          requested_by?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewer_id?: string | null
          status?: Database["public"]["Enums"]["task_request_status"]
          submitted_at?: string | null
          version?: number
          work_item_id: string
        }
        Update: {
          created_at?: string
          created_task_id?: string | null
          id?: string
          note?: string | null
          proposed_name?: string
          proposed_parent_id?: string | null
          proposed_pic_id?: string | null
          proposed_task_end?: string | null
          proposed_task_start?: string | null
          proposed_weight?: number | null
          requested_by?: string
          review_note?: string | null
          reviewed_at?: string | null
          reviewer_id?: string | null
          status?: Database["public"]["Enums"]["task_request_status"]
          submitted_at?: string | null
          version?: number
          work_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_requests_created_task_id_fkey"
            columns: ["created_task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_requests_created_task_id_fkey"
            columns: ["created_task_id"]
            isOneToOne: false
            referencedRelation: "v_task_time"
            referencedColumns: ["task_id"]
          },
          {
            foreignKeyName: "task_requests_proposed_parent_id_fkey"
            columns: ["proposed_parent_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_requests_proposed_parent_id_fkey"
            columns: ["proposed_parent_id"]
            isOneToOne: false
            referencedRelation: "v_task_time"
            referencedColumns: ["task_id"]
          },
          {
            foreignKeyName: "task_requests_proposed_pic_id_fkey"
            columns: ["proposed_pic_id"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_requests_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "task_requests_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_mh"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "task_requests_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_progress"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "task_requests_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
        ]
      }
      tasks: {
        Row: {
          actual_end: string | null
          asset_id: string | null
          created_at: string
          created_by: string | null
          id: string
          name: string
          notion_id: string | null
          parent_id: string | null
          pic_id: string | null
          priority: Database["public"]["Enums"]["priority_level"] | null
          progress: number
          remarks: string | null
          scheduled: boolean
          stages: string[]
          status: Database["public"]["Enums"]["task_status"]
          task_category: string | null
          task_end: string | null
          task_start: string | null
          time_block_end: string | null
          time_block_start: string | null
          uic: string[]
          updated_at: string
          weight: number | null
          work_item_id: string | null
        }
        ComputedFields: never
        Insert: {
          actual_end?: string | null
          asset_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          notion_id?: string | null
          parent_id?: string | null
          pic_id?: string | null
          priority?: Database["public"]["Enums"]["priority_level"] | null
          progress?: number
          remarks?: string | null
          scheduled?: boolean
          stages?: string[]
          status?: Database["public"]["Enums"]["task_status"]
          task_category?: string | null
          task_end?: string | null
          task_start?: string | null
          time_block_end?: string | null
          time_block_start?: string | null
          uic?: string[]
          updated_at?: string
          weight?: number | null
          work_item_id?: string | null
        }
        Update: {
          actual_end?: string | null
          asset_id?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          notion_id?: string | null
          parent_id?: string | null
          pic_id?: string | null
          priority?: Database["public"]["Enums"]["priority_level"] | null
          progress?: number
          remarks?: string | null
          scheduled?: boolean
          stages?: string[]
          status?: Database["public"]["Enums"]["task_status"]
          task_category?: string | null
          task_end?: string | null
          task_start?: string | null
          time_block_end?: string | null
          time_block_start?: string | null
          uic?: string[]
          updated_at?: string
          weight?: number | null
          work_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tasks_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "v_task_time"
            referencedColumns: ["task_id"]
          },
          {
            foreignKeyName: "tasks_pic_id_fkey"
            columns: ["pic_id"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tasks_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_mh"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "tasks_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_progress"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "tasks_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
        ]
      }
      time_log_corrections: {
        Row: {
          corrected_by: string
          created_at: string
          id: string
          new_ended_at: string | null
          new_started_at: string
          old_ended_at: string | null
          old_started_at: string
          reason: string
          time_log_id: string
        }
        ComputedFields: never
        Insert: {
          corrected_by: string
          created_at?: string
          id?: string
          new_ended_at?: string | null
          new_started_at: string
          old_ended_at?: string | null
          old_started_at: string
          reason: string
          time_log_id: string
        }
        Update: {
          corrected_by?: string
          created_at?: string
          id?: string
          new_ended_at?: string | null
          new_started_at?: string
          old_ended_at?: string | null
          old_started_at?: string
          reason?: string
          time_log_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "time_log_corrections_corrected_by_fkey"
            columns: ["corrected_by"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_log_corrections_time_log_id_fkey"
            columns: ["time_log_id"]
            isOneToOne: false
            referencedRelation: "time_logs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_log_corrections_time_log_id_fkey"
            columns: ["time_log_id"]
            isOneToOne: false
            referencedRelation: "v_time_log_minutes"
            referencedColumns: ["id"]
          },
        ]
      }
      time_logs: {
        Row: {
          activity: string | null
          created_at: string
          ended_at: string | null
          focus_until: string | null
          id: string
          manual_reason: string | null
          notion_id: string | null
          personnel_id: string
          source: string
          started_at: string
          task_id: string | null
          work_item_id: string | null
        }
        ComputedFields: never
        Insert: {
          activity?: string | null
          created_at?: string
          ended_at?: string | null
          focus_until?: string | null
          id?: string
          manual_reason?: string | null
          notion_id?: string | null
          personnel_id?: string
          source?: string
          started_at: string
          task_id?: string | null
          work_item_id?: string | null
        }
        Update: {
          activity?: string | null
          created_at?: string
          ended_at?: string | null
          focus_until?: string | null
          id?: string
          manual_reason?: string | null
          notion_id?: string | null
          personnel_id?: string
          source?: string
          started_at?: string
          task_id?: string | null
          work_item_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "time_logs_personnel_id_fkey"
            columns: ["personnel_id"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_logs_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_logs_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "v_task_time"
            referencedColumns: ["task_id"]
          },
          {
            foreignKeyName: "time_logs_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_mh"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "time_logs_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_progress"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "time_logs_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
        ]
      }
      unit_assignments: {
        Row: {
          id: string
          org_unit_id: string
          personnel_id: string
          position: string | null
          valid_from: string
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          org_unit_id: string
          personnel_id: string
          position?: string | null
          valid_from?: string
          valid_to?: string | null
        }
        Update: {
          id?: string
          org_unit_id?: string
          personnel_id?: string
          position?: string | null
          valid_from?: string
          valid_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "unit_assignments_org_unit_id_fkey"
            columns: ["org_unit_id"]
            isOneToOne: false
            referencedRelation: "org_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_assignments_personnel_id_fkey"
            columns: ["personnel_id"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
        ]
      }
      work_item_finance: {
        Row: {
          amount: number | null
          billing_status: Database["public"]["Enums"]["billing_status"]
          budget: number | null
          estimated_revenue: number | null
          mh_rate: number | null
          proposed_cogs: number | null
          updated_at: string
          work_item_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number | null
          billing_status?: Database["public"]["Enums"]["billing_status"]
          budget?: number | null
          estimated_revenue?: number | null
          mh_rate?: number | null
          proposed_cogs?: number | null
          updated_at?: string
          work_item_id: string
        }
        Update: {
          amount?: number | null
          billing_status?: Database["public"]["Enums"]["billing_status"]
          budget?: number | null
          estimated_revenue?: number | null
          mh_rate?: number | null
          proposed_cogs?: number | null
          updated_at?: string
          work_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_item_finance_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: true
            referencedRelation: "v_work_item_mh"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "work_item_finance_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: true
            referencedRelation: "v_work_item_progress"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "work_item_finance_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: true
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
        ]
      }
      work_item_members: {
        Row: {
          added_at: string
          personnel_id: string
          role: Database["public"]["Enums"]["member_role"]
          work_item_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          personnel_id: string
          role?: Database["public"]["Enums"]["member_role"]
          work_item_id: string
        }
        Update: {
          added_at?: string
          personnel_id?: string
          role?: Database["public"]["Enums"]["member_role"]
          work_item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_item_members_personnel_id_fkey"
            columns: ["personnel_id"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_item_members_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_mh"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "work_item_members_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_progress"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "work_item_members_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
        ]
      }
      work_items: {
        Row: {
          actual_end: string | null
          actual_start: string | null
          archived: boolean
          category_id: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          description: string | null
          effort: number | null
          id: string
          manual_progress: number | null
          name: string
          notion_id: string | null
          org_unit_id: string | null
          plan_end: string | null
          plan_start: string | null
          pm_id: string | null
          prerequisite: string | null
          priority: Database["public"]["Enums"]["priority_level"] | null
          progress_type: string
          standard_mh: number | null
          standard_tat_days: number | null
          status: Database["public"]["Enums"]["work_item_status"]
          tat_compliance: string | null
          type: Database["public"]["Enums"]["work_item_type"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actual_end?: string | null
          actual_start?: string | null
          archived?: boolean
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          description?: string | null
          effort?: number | null
          id?: string
          manual_progress?: number | null
          name: string
          notion_id?: string | null
          org_unit_id?: string | null
          plan_end?: string | null
          plan_start?: string | null
          pm_id?: string | null
          prerequisite?: string | null
          priority?: Database["public"]["Enums"]["priority_level"] | null
          progress_type?: string
          standard_mh?: number | null
          standard_tat_days?: number | null
          status?: Database["public"]["Enums"]["work_item_status"]
          tat_compliance?: string | null
          type?: Database["public"]["Enums"]["work_item_type"]
          updated_at?: string
        }
        Update: {
          actual_end?: string | null
          actual_start?: string | null
          archived?: boolean
          category_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          description?: string | null
          effort?: number | null
          id?: string
          manual_progress?: number | null
          name?: string
          notion_id?: string | null
          org_unit_id?: string | null
          plan_end?: string | null
          plan_start?: string | null
          pm_id?: string | null
          prerequisite?: string | null
          priority?: Database["public"]["Enums"]["priority_level"] | null
          progress_type?: string
          standard_mh?: number | null
          standard_tat_days?: number | null
          status?: Database["public"]["Enums"]["work_item_status"]
          tat_compliance?: string | null
          type?: Database["public"]["Enums"]["work_item_type"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "work_items_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_items_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_items_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_items_org_unit_id_fkey"
            columns: ["org_unit_id"]
            isOneToOne: false
            referencedRelation: "org_units"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_items_pm_id_fkey"
            columns: ["pm_id"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
        ]
      }
      work_standards: {
        Row: {
          category_id: string | null
          created_at: string
          id: string
          name: string
          org_unit_id: string | null
        }
        ComputedFields: never
        Insert: {
          category_id?: string | null
          created_at?: string
          id?: string
          name: string
          org_unit_id?: string | null
        }
        Update: {
          category_id?: string | null
          created_at?: string
          id?: string
          name?: string
          org_unit_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "work_standards_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "work_standards_org_unit_id_fkey"
            columns: ["org_unit_id"]
            isOneToOne: false
            referencedRelation: "org_units"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_task_time: {
        Row: {
          minutes_last_7d: number | null
          task_id: string | null
          total_minutes: number | null
          work_item_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "tasks_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_mh"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "tasks_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "v_work_item_progress"
            referencedColumns: ["work_item_id"]
          },
          {
            foreignKeyName: "tasks_work_item_id_fkey"
            columns: ["work_item_id"]
            isOneToOne: false
            referencedRelation: "work_items"
            referencedColumns: ["id"]
          },
        ]
      }
      v_time_log_minutes: {
        Row: {
          effective_end: string | null
          id: string | null
          minutes: number | null
          personnel_id: string | null
          running: boolean | null
          started_at: string | null
          task_id: string | null
          work_item_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "time_logs_personnel_id_fkey"
            columns: ["personnel_id"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_logs_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "time_logs_task_id_fkey"
            columns: ["task_id"]
            isOneToOne: false
            referencedRelation: "v_task_time"
            referencedColumns: ["task_id"]
          },
        ]
      }
      v_weekly_mh: {
        Row: {
          hours: number | null
          personnel_id: string | null
          week_start: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "time_logs_personnel_id_fkey"
            columns: ["personnel_id"]
            isOneToOne: false
            referencedRelation: "personnel"
            referencedColumns: ["id"]
          },
        ]
      }
      v_work_item_mh: {
        Row: {
          mh_last_7d: number | null
          total_mh: number | null
          work_item_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_work_item_progress: {
        Row: {
          progress: number | null
          progress_type: string | null
          task_count: number | null
          tasks_without_weight: number | null
          work_item_id: string | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      correct_time_log: {
        Args: {
          p_end: string
          p_log: string
          p_reason: string
          p_start: string
        }
        Returns: {
          activity: string | null
          created_at: string
          ended_at: string | null
          focus_until: string | null
          id: string
          manual_reason: string | null
          notion_id: string | null
          personnel_id: string
          source: string
          started_at: string
          task_id: string | null
          work_item_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "time_logs"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      current_personnel_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      review_task_request: {
        Args: { p_decision: string; p_note?: string; p_request: string }
        Returns: {
          created_at: string
          created_task_id: string | null
          id: string
          note: string | null
          proposed_name: string
          proposed_parent_id: string | null
          proposed_pic_id: string | null
          proposed_task_end: string | null
          proposed_task_start: string | null
          proposed_weight: number | null
          requested_by: string
          review_note: string | null
          reviewed_at: string | null
          reviewer_id: string | null
          status: Database["public"]["Enums"]["task_request_status"]
          submitted_at: string | null
          version: number
          work_item_id: string
        }
        SetofOptions: {
          from: "*"
          to: "task_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      app_role:
        | "master_admin"
        | "group_head"
        | "division_head"
        | "department_head"
        | "viewer"
      asset_type: "aircraft" | "engine" | "apu" | "propeller" | "other"
      billing_status:
        | "N/A"
        | "Not started"
        | "Non Revenue Project"
        | "Project Inprogress"
        | "Prepare COGS"
        | "CSSM Informed"
        | "COGS Submitted to CSSM"
        | "Collecting Billing Documents"
        | "Submitted to Customer"
        | "Partially Billed"
        | "Under Negotiation"
        | "Approved by Customer"
        | "IBT Submitted"
        | "Rejected by Customer"
        | "PBTH"
        | "Billed"
      checklist_status:
        | "Not Provided"
        | "Not Requested"
        | "Not Applicable"
        | "Operator Responsibility"
        | "Requested"
        | "Submitted"
        | "Partially Submitted"
        | "Need Revision"
        | "Not Required"
        | "Closed"
      finding_status: "Recorded" | "Followed Up" | "Closed"
      member_role: "pm" | "member"
      milestone_status: "Not started" | "In progress" | "Done"
      note_category:
        | "Meeting Note"
        | "Lesson Learn"
        | "Document"
        | "Progress Activity"
      notification_state: "pending" | "sent" | "failed"
      org_level: "group" | "division" | "department"
      pica_status: "Open" | "In progress" | "Info" | "Cancel" | "Closed"
      priority_level: "Low" | "Medium" | "High" | "Urgent"
      task_request_status:
        | "draft"
        | "submitted"
        | "approved"
        | "returned"
        | "rejected"
      task_status: "Not started" | "Waiting" | "In Progress" | "Doing" | "Done"
      work_item_status:
        | "Dummy"
        | "Not started"
        | "Re-Open"
        | "Waiting Customer Feedback"
        | "Billing In Progress"
        | "Idle"
        | "In progress"
        | "Canceled"
        | "Closed"
      work_item_type: "project" | "ad_hoc" | "routine"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: [
        "master_admin",
        "group_head",
        "division_head",
        "department_head",
        "viewer",
      ],
      asset_type: ["aircraft", "engine", "apu", "propeller", "other"],
      billing_status: [
        "N/A",
        "Not started",
        "Non Revenue Project",
        "Project Inprogress",
        "Prepare COGS",
        "CSSM Informed",
        "COGS Submitted to CSSM",
        "Collecting Billing Documents",
        "Submitted to Customer",
        "Partially Billed",
        "Under Negotiation",
        "Approved by Customer",
        "IBT Submitted",
        "Rejected by Customer",
        "PBTH",
        "Billed",
      ],
      checklist_status: [
        "Not Provided",
        "Not Requested",
        "Not Applicable",
        "Operator Responsibility",
        "Requested",
        "Submitted",
        "Partially Submitted",
        "Need Revision",
        "Not Required",
        "Closed",
      ],
      finding_status: ["Recorded", "Followed Up", "Closed"],
      member_role: ["pm", "member"],
      milestone_status: ["Not started", "In progress", "Done"],
      note_category: [
        "Meeting Note",
        "Lesson Learn",
        "Document",
        "Progress Activity",
      ],
      notification_state: ["pending", "sent", "failed"],
      org_level: ["group", "division", "department"],
      pica_status: ["Open", "In progress", "Info", "Cancel", "Closed"],
      priority_level: ["Low", "Medium", "High", "Urgent"],
      task_request_status: [
        "draft",
        "submitted",
        "approved",
        "returned",
        "rejected",
      ],
      task_status: ["Not started", "Waiting", "In Progress", "Doing", "Done"],
      work_item_status: [
        "Dummy",
        "Not started",
        "Re-Open",
        "Waiting Customer Feedback",
        "Billing In Progress",
        "Idle",
        "In progress",
        "Canceled",
        "Closed",
      ],
      work_item_type: ["project", "ad_hoc", "routine"],
    },
  },
} as const
