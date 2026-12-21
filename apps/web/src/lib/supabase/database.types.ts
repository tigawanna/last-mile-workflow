export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      accounting_exports: {
        Row: {
          destination_url: string;
          finished_at: string | null;
          id: string;
          payment_count: number;
          response_body: string | null;
          response_status: number | null;
          sent_at: string;
          sent_by: string | null;
          status: string;
          total_amount: number;
        };
        ComputedFields: never;
        Insert: {
          destination_url: string;
          finished_at?: string | null;
          id?: string;
          payment_count: number;
          response_body?: string | null;
          response_status?: number | null;
          sent_at?: string;
          sent_by?: string | null;
          status?: string;
          total_amount: number;
        };
        Update: {
          destination_url?: string;
          finished_at?: string | null;
          id?: string;
          payment_count?: number;
          response_body?: string | null;
          response_status?: number | null;
          sent_at?: string;
          sent_by?: string | null;
          status?: string;
          total_amount?: number;
        };
        Relationships: [];
      };
      audit_log: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          id: number;
          new_data: Json | null;
          old_data: Json | null;
          record_id: string | null;
          table_name: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          id?: never;
          new_data?: Json | null;
          old_data?: Json | null;
          record_id?: string | null;
          table_name: string;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          created_at?: string;
          id?: never;
          new_data?: Json | null;
          old_data?: Json | null;
          record_id?: string | null;
          table_name?: string;
        };
        Relationships: [];
      };
      inbound_messages: {
        Row: {
          attempts: number;
          body: string | null;
          business_phone_number_id: string | null;
          captured_by: string | null;
          channel: string;
          created_at: string;
          escalated_at: string | null;
          failure_notice_sent_at: string | null;
          from_name: string | null;
          from_phone: string;
          id: string;
          is_forwarded: boolean;
          last_attempt_at: string | null;
          media_id: string | null;
          media_mime_type: string | null;
          media_path: string | null;
          message_type: string;
          payment_id: string | null;
          processing_error: string | null;
          processing_started_at: string | null;
          processing_status: string;
          provider_message_id: string | null;
          raw: NonNullable<Json>;
          received_at: string;
          tenant_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          body?: string | null;
          business_phone_number_id?: string | null;
          captured_by?: string | null;
          channel?: string;
          created_at?: string;
          escalated_at?: string | null;
          failure_notice_sent_at?: string | null;
          from_name?: string | null;
          from_phone: string;
          id?: string;
          is_forwarded?: boolean;
          last_attempt_at?: string | null;
          media_id?: string | null;
          media_mime_type?: string | null;
          media_path?: string | null;
          message_type: string;
          payment_id?: string | null;
          processing_error?: string | null;
          processing_started_at?: string | null;
          processing_status?: string;
          provider_message_id?: string | null;
          raw?: NonNullable<Json>;
          received_at: string;
          tenant_id?: string | null;
        };
        Update: {
          attempts?: number;
          body?: string | null;
          business_phone_number_id?: string | null;
          captured_by?: string | null;
          channel?: string;
          created_at?: string;
          escalated_at?: string | null;
          failure_notice_sent_at?: string | null;
          from_name?: string | null;
          from_phone?: string;
          id?: string;
          is_forwarded?: boolean;
          last_attempt_at?: string | null;
          media_id?: string | null;
          media_mime_type?: string | null;
          media_path?: string | null;
          message_type?: string;
          payment_id?: string | null;
          processing_error?: string | null;
          processing_started_at?: string | null;
          processing_status?: string;
          provider_message_id?: string | null;
          raw?: NonNullable<Json>;
          received_at?: string;
          tenant_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "inbound_messages_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inbound_messages_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      messages_outbound: {
        Row: {
          body: string;
          created_at: string;
          error: string | null;
          id: string;
          inbound_message_id: string | null;
          kind: string;
          payment_id: string | null;
          provider_message_id: string | null;
          sent_by: string | null;
          status: string;
          template: string;
          tenant_id: string | null;
          to_phone: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          error?: string | null;
          id?: string;
          inbound_message_id?: string | null;
          kind: string;
          payment_id?: string | null;
          provider_message_id?: string | null;
          sent_by?: string | null;
          status: string;
          template: string;
          tenant_id?: string | null;
          to_phone: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          error?: string | null;
          id?: string;
          inbound_message_id?: string | null;
          kind?: string;
          payment_id?: string | null;
          provider_message_id?: string | null;
          sent_by?: string | null;
          status?: string;
          template?: string;
          tenant_id?: string | null;
          to_phone?: string;
        };
        Relationships: [
          {
            foreignKeyName: "messages_outbound_inbound_message_id_fkey";
            columns: ["inbound_message_id"];
            isOneToOne: false;
            referencedRelation: "inbound_messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_outbound_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "messages_outbound_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      model_runs: {
        Row: {
          cost_usd: number | null;
          created_at: string;
          error: string | null;
          id: string;
          inbound_message_id: string | null;
          input_kind: string;
          input_tokens: number | null;
          latency_ms: number | null;
          model_id: string;
          outcome: string;
          output: Json | null;
          output_tokens: number | null;
        };
        ComputedFields: never;
        Insert: {
          cost_usd?: number | null;
          created_at?: string;
          error?: string | null;
          id?: string;
          inbound_message_id?: string | null;
          input_kind: string;
          input_tokens?: number | null;
          latency_ms?: number | null;
          model_id: string;
          outcome: string;
          output?: Json | null;
          output_tokens?: number | null;
        };
        Update: {
          cost_usd?: number | null;
          created_at?: string;
          error?: string | null;
          id?: string;
          inbound_message_id?: string | null;
          input_kind?: string;
          input_tokens?: number | null;
          latency_ms?: number | null;
          model_id?: string;
          outcome?: string;
          output?: Json | null;
          output_tokens?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "model_runs_inbound_message_id_fkey";
            columns: ["inbound_message_id"];
            isOneToOne: false;
            referencedRelation: "inbound_messages";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_reviews: {
        Row: {
          changes: NonNullable<Json>;
          created_at: string;
          decision: string;
          from_status: string;
          id: number;
          note: string | null;
          payment_id: string;
          reviewer_id: string | null;
          to_status: string;
        };
        ComputedFields: never;
        Insert: {
          changes?: NonNullable<Json>;
          created_at?: string;
          decision: string;
          from_status: string;
          id?: never;
          note?: string | null;
          payment_id: string;
          reviewer_id?: string | null;
          to_status: string;
        };
        Update: {
          changes?: NonNullable<Json>;
          created_at?: string;
          decision?: string;
          from_status?: string;
          id?: never;
          note?: string | null;
          payment_id?: string;
          reviewer_id?: string | null;
          to_status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payment_reviews_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "payments";
            referencedColumns: ["id"];
          },
        ];
      };
      payments: {
        Row: {
          accounting_export_id: string | null;
          amount: number;
          created_at: string;
          created_by: string | null;
          currency: string;
          dispute_notified_at: string | null;
          extracted: Json | null;
          extraction_method: string | null;
          id: string;
          inbound_message_id: string | null;
          notes: string | null;
          original_media_path: string | null;
          payment_date: string;
          payment_method: string;
          property_name: string | null;
          reconciliation_run_id: string | null;
          rent_period: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          statement_amount: number | null;
          status: string;
          tenant_id: string | null;
          tenant_name: string;
          tenant_phone: string | null;
          transaction_reference: string | null;
          unit: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          accounting_export_id?: string | null;
          amount: number;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          dispute_notified_at?: string | null;
          extracted?: Json | null;
          extraction_method?: string | null;
          id?: string;
          inbound_message_id?: string | null;
          notes?: string | null;
          original_media_path?: string | null;
          payment_date?: string;
          payment_method: string;
          property_name?: string | null;
          reconciliation_run_id?: string | null;
          rent_period?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          statement_amount?: number | null;
          status?: string;
          tenant_id?: string | null;
          tenant_name: string;
          tenant_phone?: string | null;
          transaction_reference?: string | null;
          unit?: string | null;
          updated_at?: string;
        };
        Update: {
          accounting_export_id?: string | null;
          amount?: number;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          dispute_notified_at?: string | null;
          extracted?: Json | null;
          extraction_method?: string | null;
          id?: string;
          inbound_message_id?: string | null;
          notes?: string | null;
          original_media_path?: string | null;
          payment_date?: string;
          payment_method?: string;
          property_name?: string | null;
          reconciliation_run_id?: string | null;
          rent_period?: string | null;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          statement_amount?: number | null;
          status?: string;
          tenant_id?: string | null;
          tenant_name?: string;
          tenant_phone?: string | null;
          transaction_reference?: string | null;
          unit?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payments_accounting_export_id_fkey";
            columns: ["accounting_export_id"];
            isOneToOne: false;
            referencedRelation: "accounting_exports";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_inbound_message_id_fkey";
            columns: ["inbound_message_id"];
            isOneToOne: false;
            referencedRelation: "inbound_messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_reconciliation_run_id_fkey";
            columns: ["reconciliation_run_id"];
            isOneToOne: false;
            referencedRelation: "reconciliation_runs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_tenant_id_fkey";
            columns: ["tenant_id"];
            isOneToOne: false;
            referencedRelation: "tenants";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          created_by: string | null;
          email: string | null;
          full_name: string | null;
          id: string;
          is_active: boolean;
          role: Database["public"]["Enums"]["app_role"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          full_name?: string | null;
          id: string;
          is_active?: boolean;
          role?: Database["public"]["Enums"]["app_role"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          email?: string | null;
          full_name?: string | null;
          id?: string;
          is_active?: boolean;
          role?: Database["public"]["Enums"]["app_role"];
          updated_at?: string;
        };
        Relationships: [];
      };
      reconciliation_runs: {
        Row: {
          cleared_dispute_count: number;
          confirmed_unverified_count: number;
          disputed_count: number;
          file_name: string | null;
          file_path: string;
          id: string;
          insufficient_count: number;
          matched_count: number;
          period: string;
          run_at: string;
          run_by: string | null;
          statement_codes: number;
          unclaimed_count: number;
        };
        ComputedFields: never;
        Insert: {
          cleared_dispute_count?: number;
          confirmed_unverified_count?: number;
          disputed_count?: number;
          file_name?: string | null;
          file_path: string;
          id?: string;
          insufficient_count?: number;
          matched_count?: number;
          period: string;
          run_at?: string;
          run_by?: string | null;
          statement_codes?: number;
          unclaimed_count?: number;
        };
        Update: {
          cleared_dispute_count?: number;
          confirmed_unverified_count?: number;
          disputed_count?: number;
          file_name?: string | null;
          file_path?: string;
          id?: string;
          insufficient_count?: number;
          matched_count?: number;
          period?: string;
          run_at?: string;
          run_by?: string | null;
          statement_codes?: number;
          unclaimed_count?: number;
        };
        Relationships: [];
      };
      tenants: {
        Row: {
          active: boolean;
          alternate_phones: string[];
          auth_user_id: string | null;
          created_at: string;
          created_by: string | null;
          full_name: string | null;
          id: string;
          monthly_rent: number | null;
          phone_e164: string;
          property_name: string | null;
          rent_start_date: string | null;
          source: string;
          unit: string | null;
          updated_at: string;
          whatsapp_name: string | null;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          alternate_phones?: string[];
          auth_user_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          full_name?: string | null;
          id?: string;
          monthly_rent?: number | null;
          phone_e164: string;
          property_name?: string | null;
          rent_start_date?: string | null;
          source?: string;
          unit?: string | null;
          updated_at?: string;
          whatsapp_name?: string | null;
        };
        Update: {
          active?: boolean;
          alternate_phones?: string[];
          auth_user_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          full_name?: string | null;
          id?: string;
          monthly_rent?: number | null;
          phone_e164?: string;
          property_name?: string | null;
          rent_start_date?: string | null;
          source?: string;
          unit?: string | null;
          updated_at?: string;
          whatsapp_name?: string | null;
        };
        Relationships: [];
      };
      workspace_settings: {
        Row: {
          accounting_webhook_url: string | null;
          dispute_template: string;
          id: string;
          insufficient_template: string;
          model_extraction_enabled: boolean;
          model_id: string | null;
          receipt_reply_enabled: boolean;
          receipt_reply_template: string;
          singleton: boolean;
          unreadable_reply_enabled: boolean;
          unreadable_reply_template: string;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          accounting_webhook_url?: string | null;
          dispute_template?: string;
          id?: string;
          insufficient_template?: string;
          model_extraction_enabled?: boolean;
          model_id?: string | null;
          receipt_reply_enabled?: boolean;
          receipt_reply_template?: string;
          singleton?: boolean;
          unreadable_reply_enabled?: boolean;
          unreadable_reply_template?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          accounting_webhook_url?: string | null;
          dispute_template?: string;
          id?: string;
          insufficient_template?: string;
          model_extraction_enabled?: boolean;
          model_id?: string | null;
          receipt_reply_enabled?: boolean;
          receipt_reply_template?: string;
          singleton?: boolean;
          unreadable_reply_enabled?: boolean;
          unreadable_reply_template?: string;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      attach_payment_tenant: {
        Args: { p_payment_id: string; p_remember_phone?: boolean; p_tenant_id: string };
        Returns: {
          accounting_export_id: string | null;
          amount: number;
          created_at: string;
          created_by: string | null;
          currency: string;
          dispute_notified_at: string | null;
          extracted: Json | null;
          extraction_method: string | null;
          id: string;
          inbound_message_id: string | null;
          notes: string | null;
          original_media_path: string | null;
          payment_date: string;
          payment_method: string;
          property_name: string | null;
          reconciliation_run_id: string | null;
          rent_period: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          statement_amount: number | null;
          status: string;
          tenant_id: string | null;
          tenant_name: string;
          tenant_phone: string | null;
          transaction_reference: string | null;
          unit: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "payments";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      preview_reconciliation: {
        Args: { p_amounts?: Json; p_codes: string[]; p_period: string };
        Returns: Json;
      };
      reconcile_payments: {
        Args: {
          p_amounts?: Json;
          p_codes: string[];
          p_file_name?: string;
          p_file_path: string;
          p_period: string;
        };
        Returns: {
          cleared_dispute_count: number;
          confirmed_unverified_count: number;
          disputed_count: number;
          file_name: string | null;
          file_path: string;
          id: string;
          insufficient_count: number;
          matched_count: number;
          period: string;
          run_at: string;
          run_by: string | null;
          statement_codes: number;
          unclaimed_count: number;
        };
        SetofOptions: {
          from: "*";
          to: "reconciliation_runs";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      review_payment: {
        Args: {
          p_changes?: Json;
          p_decision: string;
          p_expected_status: string;
          p_note?: string;
          p_payment_id: string;
        };
        Returns: {
          accounting_export_id: string | null;
          amount: number;
          created_at: string;
          created_by: string | null;
          currency: string;
          dispute_notified_at: string | null;
          extracted: Json | null;
          extraction_method: string | null;
          id: string;
          inbound_message_id: string | null;
          notes: string | null;
          original_media_path: string | null;
          payment_date: string;
          payment_method: string;
          property_name: string | null;
          reconciliation_run_id: string | null;
          rent_period: string | null;
          reviewed_at: string | null;
          reviewed_by: string | null;
          statement_amount: number | null;
          status: string;
          tenant_id: string | null;
          tenant_name: string;
          tenant_phone: string | null;
          transaction_reference: string | null;
          unit: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: "*";
          to: "payments";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
    };
    Enums: {
      app_role: "admin" | "employee" | "tenant";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      app_role: ["admin", "employee", "tenant"],
    },
  },
} as const;
