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
      ai_usage: {
        Row: {
          count: number
          id: number
          kind: string
          usage_date: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          count?: number
          id?: never
          kind: string
          usage_date: string
          user_id?: string | null
        }
        Update: {
          count?: number
          id?: never
          kind?: string
          usage_date?: string
          user_id?: string | null
        }
        Relationships: []
      }
      cardio_entries: {
        Row: {
          created_at: string
          distance_km: number | null
          duration_min: number | null
          exercise_id: string
          id: string
          kcal_burned: number | null
          kcal_override: number | null
          speed_kmh: number | null
          user_id: string
          workout_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          distance_km?: number | null
          duration_min?: number | null
          exercise_id: string
          id?: string
          kcal_burned?: number | null
          kcal_override?: number | null
          speed_kmh?: number | null
          user_id?: string
          workout_id: string
        }
        Update: {
          created_at?: string
          distance_km?: number | null
          duration_min?: number | null
          exercise_id?: string
          id?: string
          kcal_burned?: number | null
          kcal_override?: number | null
          speed_kmh?: number | null
          user_id?: string
          workout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cardio_entries_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cardio_entries_workout_id_user_id_fkey"
            columns: ["workout_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workouts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          role: string
          user_id?: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      exercises: {
        Row: {
          created_at: string
          id: string
          kind: string
          met: number | null
          met_by_speed: Json | null
          muscle_group: string | null
          name: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          met?: number | null
          met_by_speed?: Json | null
          muscle_group?: string | null
          name: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          met?: number | null
          met_by_speed?: Json | null
          muscle_group?: string | null
          name?: string
          user_id?: string | null
        }
        Relationships: []
      }
      favorites: {
        Row: {
          created_at: string
          id: string
          items: NonNullable<Json>
          name: string
          use_count: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          items: NonNullable<Json>
          name: string
          use_count?: number
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          items?: NonNullable<Json>
          name?: string
          use_count?: number
          user_id?: string
        }
        Relationships: []
      }
      meal_items: {
        Row: {
          ai_confidence: number | null
          carbs_g: number
          created_at: string
          fat_g: number
          id: string
          kcal: number
          meal_id: string
          name: string
          protein_g: number
          quantity_text: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_confidence?: number | null
          carbs_g?: number
          created_at?: string
          fat_g?: number
          id?: string
          kcal: number
          meal_id: string
          name: string
          protein_g?: number
          quantity_text?: string | null
          user_id?: string
        }
        Update: {
          ai_confidence?: number | null
          carbs_g?: number
          created_at?: string
          fat_g?: number
          id?: string
          kcal?: number
          meal_id?: string
          name?: string
          protein_g?: number
          quantity_text?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_items_meal_id_user_id_fkey"
            columns: ["meal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "meals"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      meals: {
        Row: {
          ai_raw: Json | null
          created_at: string
          id: string
          is_sample: boolean
          local_date: string
          logged_at: string
          meal_type: string
          photo_path: string | null
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_raw?: Json | null
          created_at?: string
          id?: string
          is_sample?: boolean
          local_date: string
          logged_at?: string
          meal_type: string
          photo_path?: string | null
          source: string
          user_id?: string
        }
        Update: {
          ai_raw?: Json | null
          created_at?: string
          id?: string
          is_sample?: boolean
          local_date?: string
          logged_at?: string
          meal_type?: string
          photo_path?: string | null
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          activity_level: string | null
          birth_year: number | null
          created_at: string
          exercise_eatback_pct: number
          formula_sex: string | null
          gender: string | null
          goal: string | null
          height_cm: number | null
          id: string
          is_guest: boolean
          onboarded_at: string | null
          target_carbs_g: number | null
          target_fat_g: number | null
          target_kcal: number | null
          target_protein_g: number | null
          targets_overridden: boolean
          timezone: string
          units_pref: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activity_level?: string | null
          birth_year?: number | null
          created_at?: string
          exercise_eatback_pct?: number
          formula_sex?: string | null
          gender?: string | null
          goal?: string | null
          height_cm?: number | null
          id: string
          is_guest?: boolean
          onboarded_at?: string | null
          target_carbs_g?: number | null
          target_fat_g?: number | null
          target_kcal?: number | null
          target_protein_g?: number | null
          targets_overridden?: boolean
          timezone?: string
          units_pref?: string
          updated_at?: string
        }
        Update: {
          activity_level?: string | null
          birth_year?: number | null
          created_at?: string
          exercise_eatback_pct?: number
          formula_sex?: string | null
          gender?: string | null
          goal?: string | null
          height_cm?: number | null
          id?: string
          is_guest?: boolean
          onboarded_at?: string | null
          target_carbs_g?: number | null
          target_fat_g?: number | null
          target_kcal?: number | null
          target_protein_g?: number | null
          targets_overridden?: boolean
          timezone?: string
          units_pref?: string
          updated_at?: string
        }
        Relationships: []
      }
      progress: {
        Row: {
          active_days: string[]
          badges: NonNullable<Json>
          best_streak: number
          goals_hit: number
          last_active_day: string | null
          last_xp_at: string | null
          streak: number
          today_count: number
          today_counts: NonNullable<Json>
          today_day: string | null
          total_events: number
          updated_at: string
          user_id: string
          xp: number
        }
        ComputedFields: never
        Insert: {
          active_days?: string[]
          badges?: NonNullable<Json>
          best_streak?: number
          goals_hit?: number
          last_active_day?: string | null
          last_xp_at?: string | null
          streak?: number
          today_count?: number
          today_counts?: NonNullable<Json>
          today_day?: string | null
          total_events?: number
          updated_at?: string
          user_id: string
          xp?: number
        }
        Update: {
          active_days?: string[]
          badges?: NonNullable<Json>
          best_streak?: number
          goals_hit?: number
          last_active_day?: string | null
          last_xp_at?: string | null
          streak?: number
          today_count?: number
          today_counts?: NonNullable<Json>
          today_day?: string | null
          total_events?: number
          updated_at?: string
          user_id?: string
          xp?: number
        }
        Relationships: []
      }
      weight_entries: {
        Row: {
          created_at: string
          id: string
          is_sample: boolean
          local_date: string
          user_id: string
          weight_kg: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_sample?: boolean
          local_date: string
          user_id?: string
          weight_kg: number
        }
        Update: {
          created_at?: string
          id?: string
          is_sample?: boolean
          local_date?: string
          user_id?: string
          weight_kg?: number
        }
        Relationships: []
      }
      workout_sets: {
        Row: {
          created_at: string
          done: boolean
          done_at: string | null
          exercise_id: string
          id: string
          position: number
          reps: number
          set_no: number
          user_id: string
          weight_kg: number
          workout_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          done?: boolean
          done_at?: string | null
          exercise_id: string
          id?: string
          position: number
          reps?: number
          set_no: number
          user_id?: string
          weight_kg?: number
          workout_id: string
        }
        Update: {
          created_at?: string
          done?: boolean
          done_at?: string | null
          exercise_id?: string
          id?: string
          position?: number
          reps?: number
          set_no?: number
          user_id?: string
          weight_kg?: number
          workout_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_sets_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_sets_workout_id_user_id_fkey"
            columns: ["workout_id", "user_id"]
            isOneToOne: false
            referencedRelation: "workouts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      workouts: {
        Row: {
          created_at: string
          duration_min: number | null
          ended_at: string | null
          id: string
          is_sample: boolean
          kcal_burned: number | null
          kcal_override: number | null
          local_date: string
          notes: string | null
          started_at: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_min?: number | null
          ended_at?: string | null
          id?: string
          is_sample?: boolean
          kcal_burned?: number | null
          kcal_override?: number | null
          local_date: string
          notes?: string | null
          started_at?: string
          status?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          duration_min?: number | null
          ended_at?: string | null
          id?: string
          is_sample?: boolean
          kcal_burned?: number | null
          kcal_override?: number | null
          local_date?: string
          notes?: string | null
          started_at?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      auto_close_workouts: { Args: Record<PropertyKey, never>; Returns: number }
      increment_ai_usage: {
        Args: {
          p_cap: number
          p_global_cap: number
          p_kind: string
          p_user: string
        }
        Returns: {
          allowed: boolean
          global_count: number
          reason: string
          user_count: number
        }[]
      }
      log_favorite: {
        Args: {
          p_favorite_id: string
          p_local_date: string
          p_meal_type: string
        }
        Returns: string
      }
      update_meal: {
        Args: { p_items: Json; p_meal_id: string; p_meal_type: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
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
    Enums: {},
  },
} as const
