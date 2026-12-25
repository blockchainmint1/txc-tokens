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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      icon_upload_log: {
        Row: {
          cid: string | null
          created_at: string
          id: string
          ip: string
          sha256: string
        }
        ComputedFields: never
        Insert: {
          cid?: string | null
          created_at?: string
          id?: string
          ip: string
          sha256: string
        }
        Update: {
          cid?: string | null
          created_at?: string
          id?: string
          ip?: string
          sha256?: string
        }
        Relationships: []
      }
      omni_tx_index: {
        Row: {
          amount: string | null
          block: number | null
          blocktime: number | null
          divisible: boolean | null
          indexed_at: string
          positioninblock: number | null
          propertyid: number | null
          propertyname: string | null
          receiver_addresses: string[] | null
          receivers: Json | null
          referenceaddress: string | null
          sendingaddress: string | null
          txid: string
          type: string
          type_int: number | null
          valid: boolean | null
        }
        ComputedFields: never
        Insert: {
          amount?: string | null
          block?: number | null
          blocktime?: number | null
          divisible?: boolean | null
          indexed_at?: string
          positioninblock?: number | null
          propertyid?: number | null
          propertyname?: string | null
          receiver_addresses?: string[] | null
          receivers?: Json | null
          referenceaddress?: string | null
          sendingaddress?: string | null
          txid: string
          type?: string
          type_int?: number | null
          valid?: boolean | null
        }
        Update: {
          amount?: string | null
          block?: number | null
          blocktime?: number | null
          divisible?: boolean | null
          indexed_at?: string
          positioninblock?: number | null
          propertyid?: number | null
          propertyname?: string | null
          receiver_addresses?: string[] | null
          receivers?: Json | null
          referenceaddress?: string | null
          sendingaddress?: string | null
          txid?: string
          type?: string
          type_int?: number | null
          valid?: boolean | null
        }
        Relationships: []
      }
      token_cache: {
        Row: {
          cached_at: string
          category: string
          creationtxid: string
          data: string
          divisible: boolean
          fixedissuance: boolean
          freezingenabled: boolean | null
          issuer: string
          managedissuance: boolean
          name: string
          property_id: number
          refreshed_at: string
          subcategory: string
          totaltokens: string
          url: string
        }
        ComputedFields: never
        Insert: {
          cached_at?: string
          category?: string
          creationtxid: string
          data?: string
          divisible: boolean
          fixedissuance: boolean
          freezingenabled?: boolean | null
          issuer: string
          managedissuance: boolean
          name: string
          property_id: number
          refreshed_at?: string
          subcategory?: string
          totaltokens?: string
          url?: string
        }
        Update: {
          cached_at?: string
          category?: string
          creationtxid?: string
          data?: string
          divisible?: boolean
          fixedissuance?: boolean
          freezingenabled?: boolean | null
          issuer?: string
          managedissuance?: boolean
          name?: string
          property_id?: number
          refreshed_at?: string
          subcategory?: string
          totaltokens?: string
          url?: string
        }
        Relationships: []
      }
      token_icons: {
        Row: {
          created_at: string
          icon_uri: string
          issuer_address: string
          property_id: number
          signature: string
          signed_at: string
          signed_message: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          icon_uri: string
          issuer_address: string
          property_id: number
          signature: string
          signed_at?: string
          signed_message: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          icon_uri?: string
          issuer_address?: string
          property_id?: number
          signature?: string
          signed_at?: string
          signed_message?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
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
