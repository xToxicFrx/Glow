// Hand-written to match supabase/migrations/20260707090000_init.sql exactly.
// Once the Supabase project exists, replace with the generated version:
//   npx supabase gen types typescript --project-id <id> > lib/types/database.ts

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Timestamps = {
  created_at: string;
  updated_at: string;
};

export type Database = {
  public: {
    Tables: {
      user_settings: {
        Row: {
          user_id: string;
          settings: Json;
          onboarded_at: string | null;
        } & Timestamps;
        Insert: {
          user_id: string;
          settings?: Json;
          onboarded_at?: string | null;
        };
        Update: {
          settings?: Json;
          onboarded_at?: string | null;
        };
        Relationships: [];
      };
      daily_logs: {
        Row: {
          id: string;
          user_id: string;
          log_date: string;
          module: "style" | "skin" | "fitness" | "nutrition";
          required_items: Json;
          completed_items: Json;
        } & Timestamps;
        Insert: {
          id?: string;
          user_id: string;
          log_date: string;
          module: "style" | "skin" | "fitness" | "nutrition";
          required_items?: Json;
          completed_items?: Json;
        };
        Update: {
          required_items?: Json;
          completed_items?: Json;
        };
        Relationships: [];
      };
      style_items: {
        Row: {
          id: string;
          user_id: string;
          type: "fit_of_day" | "wishlist" | "signature" | "sewing_project";
          title: string | null;
          photo_path: string | null;
          item_date: string | null;
          status: "planning" | "cutting" | "sewing" | "done" | null;
          metadata: Json;
        } & Timestamps;
        Insert: {
          id?: string;
          user_id: string;
          type: "fit_of_day" | "wishlist" | "signature" | "sewing_project";
          title?: string | null;
          photo_path?: string | null;
          item_date?: string | null;
          status?: "planning" | "cutting" | "sewing" | "done" | null;
          metadata?: Json;
        };
        Update: {
          title?: string | null;
          photo_path?: string | null;
          item_date?: string | null;
          status?: "planning" | "cutting" | "sewing" | "done" | null;
          metadata?: Json;
        };
        Relationships: [];
      };
      skin_routine_steps: {
        Row: {
          id: string;
          user_id: string;
          time_of_day: "AM" | "PM";
          step_name: string;
          step_order: number;
          active: boolean;
        } & Timestamps;
        Insert: {
          id?: string;
          user_id: string;
          time_of_day: "AM" | "PM";
          step_name: string;
          step_order?: number;
          active?: boolean;
        };
        Update: {
          time_of_day?: "AM" | "PM";
          step_name?: string;
          step_order?: number;
          active?: boolean;
        };
        Relationships: [];
      };
      skin_products: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          category: "cleanser" | "moisturizer" | "spf" | "other" | null;
          started_on: string | null;
        } & Timestamps;
        Insert: {
          id?: string;
          user_id: string;
          name: string;
          category?: "cleanser" | "moisturizer" | "spf" | "other" | null;
          started_on?: string | null;
        };
        Update: {
          name?: string;
          category?: "cleanser" | "moisturizer" | "spf" | "other" | null;
          started_on?: string | null;
        };
        Relationships: [];
      };
      fitness_sessions: {
        Row: {
          id: string;
          user_id: string;
          session_date: string;
          activity_type: string | null;
          duration_minutes: number | null;
          mobility_done: boolean;
          notes: string | null;
        } & Timestamps;
        Insert: {
          id?: string;
          user_id: string;
          session_date: string;
          activity_type?: string | null;
          duration_minutes?: number | null;
          mobility_done?: boolean;
          notes?: string | null;
        };
        Update: {
          session_date?: string;
          activity_type?: string | null;
          duration_minutes?: number | null;
          mobility_done?: boolean;
          notes?: string | null;
        };
        Relationships: [];
      };
      fitness_goals: {
        Row: {
          id: string;
          user_id: string;
          skill_name: string;
          total_stages: number;
          current_stage: number;
          stages: Json;
          achieved_at: string | null;
        } & Timestamps;
        Insert: {
          id?: string;
          user_id: string;
          skill_name: string;
          total_stages: number;
          current_stage?: number;
          stages?: Json;
          achieved_at?: string | null;
        };
        Update: {
          skill_name?: string;
          total_stages?: number;
          current_stage?: number;
          stages?: Json;
          achieved_at?: string | null;
        };
        Relationships: [];
      };
      nutrition_habits: {
        Row: {
          id: string;
          user_id: string;
          habit_name: string;
          sort_order: number;
          active: boolean;
        } & Timestamps;
        Insert: {
          id?: string;
          user_id: string;
          habit_name: string;
          sort_order?: number;
          active?: boolean;
        };
        Update: {
          habit_name?: string;
          sort_order?: number;
          active?: boolean;
        };
        Relationships: [];
      };
      streaks: {
        Row: {
          user_id: string;
          module: "style" | "skin" | "fitness" | "nutrition" | "overall";
          current_count: number;
          longest_count: number;
          last_completed_date: string | null;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          module: "style" | "skin" | "fitness" | "nutrition" | "overall";
          current_count?: number;
          longest_count?: number;
          last_completed_date?: string | null;
        };
        Update: {
          current_count?: number;
          longest_count?: number;
          last_completed_date?: string | null;
        };
        Relationships: [];
      };
    };
    // Keyless mapped types, exactly as `supabase gen types` emits them — a
    // Record<string, never> here would add a string index signature that
    // collapses every table row type to never (Tables & Views intersection).
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
