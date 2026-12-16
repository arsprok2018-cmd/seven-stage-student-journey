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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      cohorts: {
        Row: {
          created_at: string
          id: string
          name: string
          starts_on: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          starts_on?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          starts_on?: string | null
        }
        Relationships: []
      }
      curator_notes: {
        Row: {
          comment: string
          id: string
          last_contact_on: string | null
          student_id: string
          task_id: Database["public"]["Enums"]["registration_task"]
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          comment?: string
          id?: string
          last_contact_on?: string | null
          student_id: string
          task_id: Database["public"]["Enums"]["registration_task"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          comment?: string
          id?: string
          last_contact_on?: string | null
          student_id?: string
          task_id?: Database["public"]["Enums"]["registration_task"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "curator_notes_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          cohort_id: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cohort_id?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id: string
          updated_at?: string
        }
        Update: {
          cohort_id?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_cohort_id_fkey"
            columns: ["cohort_id"]
            isOneToOne: false
            referencedRelation: "cohorts"
            referencedColumns: ["id"]
          },
        ]
      }
      registrations: {
        Row: {
          completed_on: string | null
          completed_unknown: boolean
          created_at: string
          gewerbe_method: string | null
          id: string
          office: string | null
          start_source: string | null
          status: Database["public"]["Enums"]["registration_status"]
          student_id: string
          submitted_on: string | null
          submitted_unknown: boolean
          task_id: Database["public"]["Enums"]["registration_task"]
          updated_at: string
          ust_requested: boolean | null
        }
        ComputedFields: never
        Insert: {
          completed_on?: string | null
          completed_unknown?: boolean
          created_at?: string
          gewerbe_method?: string | null
          id?: string
          office?: string | null
          start_source?: string | null
          status?: Database["public"]["Enums"]["registration_status"]
          student_id: string
          submitted_on?: string | null
          submitted_unknown?: boolean
          task_id: Database["public"]["Enums"]["registration_task"]
          updated_at?: string
          ust_requested?: boolean | null
        }
        Update: {
          completed_on?: string | null
          completed_unknown?: boolean
          created_at?: string
          gewerbe_method?: string | null
          id?: string
          office?: string | null
          start_source?: string | null
          status?: Database["public"]["Enums"]["registration_status"]
          student_id?: string
          submitted_on?: string | null
          submitted_unknown?: boolean
          task_id?: Database["public"]["Enums"]["registration_task"]
          updated_at?: string
          ust_requested?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "registrations_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      task_settings: {
        Row: {
          lesson_url: string | null
          long_wait_days: number | null
          task_id: Database["public"]["Enums"]["registration_task"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          lesson_url?: string | null
          long_wait_days?: number | null
          task_id: Database["public"]["Enums"]["registration_task"]
          updated_at?: string
        }
        Update: {
          lesson_url?: string | null
          long_wait_days?: number | null
          task_id?: Database["public"]["Enums"]["registration_task"]
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_staff: { Args: { _user_id: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "curator" | "student"
      registration_status:
        | "not_started"
        | "in_progress"
        | "waiting"
        | "done"
        | "not_required"
      registration_task:
        | "gewerbe"
        | "elster"
        | "fragebogen"
        | "steuernummer"
        | "ust_id"
        | "eori"
        | "lucid"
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
      app_role: ["admin", "curator", "student"],
      registration_status: [
        "not_started",
        "in_progress",
        "waiting",
        "done",
        "not_required",
      ],
      registration_task: [
        "gewerbe",
        "elster",
        "fragebogen",
        "steuernummer",
        "ust_id",
        "eori",
        "lucid",
      ],
    },
  },
} as const
