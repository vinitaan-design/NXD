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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      admin_allowlist: {
        Row: {
          added_by: string | null
          created_at: string
          email: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          email: string
          note?: string | null
        }
        Update: {
          added_by?: string | null
          created_at?: string
          email?: string
          note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_allowlist_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          after: Json | null
          before: Json | null
          created_at: string
          entity: string
          entity_id: string | null
          id: number
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity: string
          entity_id?: string | null
          id?: never
        }
        Update: {
          action?: string
          actor_id?: string | null
          after?: Json | null
          before?: Json | null
          created_at?: string
          entity?: string
          entity_id?: string | null
          id?: never
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      batch_members: {
        Row: {
          batch_id: string
          created_at: string
          joined_on: string
          left_on: string | null
          status: Database["public"]["Enums"]["batch_member_status"]
          student_id: string
          waitlist_position: number | null
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          created_at?: string
          joined_on?: string
          left_on?: string | null
          status?: Database["public"]["Enums"]["batch_member_status"]
          student_id: string
          waitlist_position?: number | null
        }
        Update: {
          batch_id?: string
          created_at?: string
          joined_on?: string
          left_on?: string | null
          status?: Database["public"]["Enums"]["batch_member_status"]
          student_id?: string
          waitlist_position?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "batch_members_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "batch_members_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      batch_slots: {
        Row: {
          batch_id: string
          duration_min: number
          id: string
          start_time: string
          timezone: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          duration_min?: number
          id?: string
          start_time: string
          timezone?: string
          weekday: number
        }
        Update: {
          batch_id?: string
          duration_min?: number
          id?: string
          start_time?: string
          timezone?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "batch_slots_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "batches"
            referencedColumns: ["id"]
          },
        ]
      }
      batches: {
        Row: {
          created_at: string
          ends_on: string | null
          id: string
          is_active: boolean
          level: string | null
          max_students: number
          name: string
          program_id: number
          starts_on: string | null
          teacher_id: string | null
          waitlist_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_on?: string | null
          id?: string
          is_active?: boolean
          level?: string | null
          max_students?: number
          name: string
          program_id: number
          starts_on?: string | null
          teacher_id?: string | null
          waitlist_enabled?: boolean
        }
        Update: {
          created_at?: string
          ends_on?: string | null
          id?: string
          is_active?: boolean
          level?: string | null
          max_students?: number
          name?: string
          program_id?: number
          starts_on?: string | null
          teacher_id?: string | null
          waitlist_enabled?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "batches_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "batches_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_connection: {
        Row: {
          calendar_id: string
          connected_at: string
          connected_by: string | null
          google_email: string
          id: number
          last_synced_at: string | null
          refresh_token_enc: string
          teacher_id: string | null
        }
        ComputedFields: never
        Insert: {
          calendar_id?: string
          connected_at?: string
          connected_by?: string | null
          google_email: string
          id?: number
          last_synced_at?: string | null
          refresh_token_enc: string
          teacher_id?: string | null
        }
        Update: {
          calendar_id?: string
          connected_at?: string
          connected_by?: string | null
          google_email?: string
          id?: number
          last_synced_at?: string | null
          refresh_token_enc?: string
          teacher_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "calendar_connection_connected_by_fkey"
            columns: ["connected_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "calendar_connection_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      class_reminders: {
        Row: {
          channel: Database["public"]["Enums"]["reminder_channel"]
          class_id: string
          id: string
          sent_at: string
          sent_by: string | null
          student_id: string
        }
        ComputedFields: never
        Insert: {
          channel: Database["public"]["Enums"]["reminder_channel"]
          class_id: string
          id?: string
          sent_at?: string
          sent_by?: string | null
          student_id: string
        }
        Update: {
          channel?: Database["public"]["Enums"]["reminder_channel"]
          class_id?: string
          id?: string
          sent_at?: string
          sent_by?: string | null
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_reminders_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_reminders_sent_by_fkey"
            columns: ["sent_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_reminders_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      classes: {
        Row: {
          batch_id: string | null
          cancel_reason: string | null
          capacity: number | null
          created_at: string
          duration_min: number
          gcal_event_id: string | null
          gcal_synced_duration: number | null
          gcal_synced_starts_at: string | null
          id: string
          kind: Database["public"]["Enums"]["class_kind"]
          meet_url: string | null
          program_id: number | null
          rescheduled_from: string | null
          slot_id: string | null
          slot_occurrence: string | null
          starts_at: string
          status: Database["public"]["Enums"]["class_status"]
          teacher_id: string | null
          title: string | null
        }
        ComputedFields: never
        Insert: {
          batch_id?: string | null
          cancel_reason?: string | null
          capacity?: number | null
          created_at?: string
          duration_min?: number
          gcal_event_id?: string | null
          gcal_synced_duration?: number | null
          gcal_synced_starts_at?: string | null
          id?: string
          kind: Database["public"]["Enums"]["class_kind"]
          meet_url?: string | null
          program_id?: number | null
          rescheduled_from?: string | null
          slot_id?: string | null
          slot_occurrence?: string | null
          starts_at: string
          status?: Database["public"]["Enums"]["class_status"]
          teacher_id?: string | null
          title?: string | null
        }
        Update: {
          batch_id?: string | null
          cancel_reason?: string | null
          capacity?: number | null
          created_at?: string
          duration_min?: number
          gcal_event_id?: string | null
          gcal_synced_duration?: number | null
          gcal_synced_starts_at?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["class_kind"]
          meet_url?: string | null
          program_id?: number | null
          rescheduled_from?: string | null
          slot_id?: string | null
          slot_occurrence?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["class_status"]
          teacher_id?: string | null
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "classes_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "classes_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "classes_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "student_slots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "classes_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      content_slots: {
        Row: {
          data: NonNullable<Json>
          id: string
          is_visible: boolean
          media_id: string | null
          slot_key: string
          sort_order: number
          student_id: string | null
        }
        ComputedFields: never
        Insert: {
          data?: NonNullable<Json>
          id?: string
          is_visible?: boolean
          media_id?: string | null
          slot_key: string
          sort_order?: number
          student_id?: string | null
        }
        Update: {
          data?: NonNullable<Json>
          id?: string
          is_visible?: boolean
          media_id?: string | null
          slot_key?: string
          sort_order?: number
          student_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "content_slots_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "content_slots_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      coupons: {
        Row: {
          account_id: string | null
          code: string | null
          created_at: string
          duration_months: number | null
          expires_at: string | null
          id: string
          is_active: boolean
          kind: Database["public"]["Enums"]["discount_kind"]
          max_uses: number | null
          used_count: number
          value: number
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          code?: string | null
          created_at?: string
          duration_months?: number | null
          expires_at?: string | null
          id?: string
          is_active?: boolean
          kind: Database["public"]["Enums"]["discount_kind"]
          max_uses?: number | null
          used_count?: number
          value: number
        }
        Update: {
          account_id?: string | null
          code?: string | null
          created_at?: string
          duration_months?: number | null
          expires_at?: string | null
          id?: string
          is_active?: boolean
          kind?: Database["public"]["Enums"]["discount_kind"]
          max_uses?: number | null
          used_count?: number
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "coupons_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          created_at: string
          id: string
          is_getting_started: boolean
          is_published: boolean
          level: string | null
          program_id: number | null
          sort_order: number
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_getting_started?: boolean
          is_published?: boolean
          level?: string | null
          program_id?: number | null
          sort_order?: number
          title: string
        }
        Update: {
          created_at?: string
          id?: string
          is_getting_started?: boolean
          is_published?: boolean
          level?: string | null
          program_id?: number | null
          sort_order?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "courses_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      curriculum_items: {
        Row: {
          added_at: string
          added_by: string | null
          grade: string | null
          id: string
          plan_id: number | null
          position: number
          sheet_music_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          added_by?: string | null
          grade?: string | null
          id?: string
          plan_id?: number | null
          position: number
          sheet_music_id: string
        }
        Update: {
          added_at?: string
          added_by?: string | null
          grade?: string | null
          id?: string
          plan_id?: number | null
          position?: number
          sheet_music_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "curriculum_items_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "curriculum_items_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "curriculum_items_sheet_music_id_fkey"
            columns: ["sheet_music_id"]
            isOneToOne: false
            referencedRelation: "sheet_music"
            referencedColumns: ["id"]
          },
        ]
      }
      enrollments: {
        Row: {
          cancelled_at: string | null
          class_id: string
          created_at: string
          late_cancel: boolean
          status: Database["public"]["Enums"]["attendance_status"]
          student_id: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          class_id: string
          created_at?: string
          late_cancel?: boolean
          status?: Database["public"]["Enums"]["attendance_status"]
          student_id: string
        }
        Update: {
          cancelled_at?: string | null
          class_id?: string
          created_at?: string
          late_cancel?: boolean
          status?: Database["public"]["Enums"]["attendance_status"]
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "enrollments_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "enrollments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_entries: {
        Row: {
          board: string
          booked_on: string | null
          certificate_received: boolean | null
          created_at: string
          fee_inr: number | null
          grade: string
          id: string
          import_key: string | null
          paid: boolean | null
          payment_ref: string | null
          result: string | null
          score: number | null
          session_month: string | null
          student_id: string | null
          student_name: string
          subject: string
          submit_by: string | null
          upload_status: string | null
          video_status: string | null
        }
        ComputedFields: never
        Insert: {
          board?: string
          booked_on?: string | null
          certificate_received?: boolean | null
          created_at?: string
          fee_inr?: number | null
          grade: string
          id?: string
          import_key?: string | null
          paid?: boolean | null
          payment_ref?: string | null
          result?: string | null
          score?: number | null
          session_month?: string | null
          student_id?: string | null
          student_name: string
          subject: string
          submit_by?: string | null
          upload_status?: string | null
          video_status?: string | null
        }
        Update: {
          board?: string
          booked_on?: string | null
          certificate_received?: boolean | null
          created_at?: string
          fee_inr?: number | null
          grade?: string
          id?: string
          import_key?: string | null
          paid?: boolean | null
          payment_ref?: string | null
          result?: string | null
          score?: number | null
          session_month?: string | null
          student_id?: string | null
          student_name?: string
          subject?: string
          submit_by?: string | null
          upload_status?: string | null
          video_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_entries_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      homework: {
        Row: {
          class_id: string | null
          completed_at: string | null
          created_at: string
          details: string | null
          due_at: string | null
          feedback: string | null
          id: string
          lesson_id: string | null
          rating: number | null
          reviewed_at: string | null
          sheet_music_id: string | null
          student_id: string
          student_note: string | null
          submitted_at: string | null
          title: string
          video_path: string | null
        }
        ComputedFields: never
        Insert: {
          class_id?: string | null
          completed_at?: string | null
          created_at?: string
          details?: string | null
          due_at?: string | null
          feedback?: string | null
          id?: string
          lesson_id?: string | null
          rating?: number | null
          reviewed_at?: string | null
          sheet_music_id?: string | null
          student_id: string
          student_note?: string | null
          submitted_at?: string | null
          title: string
          video_path?: string | null
        }
        Update: {
          class_id?: string | null
          completed_at?: string | null
          created_at?: string
          details?: string | null
          due_at?: string | null
          feedback?: string | null
          id?: string
          lesson_id?: string | null
          rating?: number | null
          reviewed_at?: string | null
          sheet_music_id?: string | null
          student_id?: string
          student_note?: string | null
          submitted_at?: string | null
          title?: string
          video_path?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "homework_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "homework_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "homework_sheet_music_id_fkey"
            columns: ["sheet_music_id"]
            isOneToOne: false
            referencedRelation: "sheet_music"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "homework_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      households: {
        Row: {
          account_id: string | null
          created_at: string
          id: string
          legacy_key: string | null
          name: string
          notes: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          created_at?: string
          id?: string
          legacy_key?: string | null
          name: string
          notes?: string | null
        }
        Update: {
          account_id?: string | null
          created_at?: string
          id?: string
          legacy_key?: string | null
          name?: string
          notes?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "households_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          account_id: string | null
          amount_inr: number
          coupon_id: string | null
          created_at: string
          currency: string
          discount_inr: number
          due_on: string | null
          household_id: string | null
          id: string
          month: string | null
          notes: string | null
          number: string | null
          paid_at: string | null
          program_id: number | null
          reported_paid_at: string | null
          reported_reference: string | null
          sent_at: string | null
          status: Database["public"]["Enums"]["invoice_status"]
          student_id: string | null
          subscription_id: string | null
          tax_inr: number
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount_inr: number
          coupon_id?: string | null
          created_at?: string
          currency?: string
          discount_inr?: number
          due_on?: string | null
          household_id?: string | null
          id?: string
          month?: string | null
          notes?: string | null
          number?: string | null
          paid_at?: string | null
          program_id?: number | null
          reported_paid_at?: string | null
          reported_reference?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          student_id?: string | null
          subscription_id?: string | null
          tax_inr?: number
        }
        Update: {
          account_id?: string | null
          amount_inr?: number
          coupon_id?: string | null
          created_at?: string
          currency?: string
          discount_inr?: number
          due_on?: string | null
          household_id?: string | null
          id?: string
          month?: string | null
          notes?: string | null
          number?: string | null
          paid_at?: string | null
          program_id?: number | null
          reported_paid_at?: string | null
          reported_reference?: string | null
          sent_at?: string | null
          status?: Database["public"]["Enums"]["invoice_status"]
          student_id?: string | null
          subscription_id?: string | null
          tax_inr?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoices_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          account_id: string | null
          age_band: string | null
          converted_at: string | null
          created_at: string
          email: string | null
          follow_up_on: string | null
          id: string
          instrument: string | null
          message: string | null
          name: string | null
          phone: string | null
          preferred_time: string | null
          program_id: number | null
          source: string | null
          status: Database["public"]["Enums"]["lead_status"]
          student_id: string | null
          trial_attended_at: string | null
          trial_booked_at: string | null
          trial_class_id: string | null
          utm_campaign: string | null
          utm_medium: string | null
          utm_source: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          age_band?: string | null
          converted_at?: string | null
          created_at?: string
          email?: string | null
          follow_up_on?: string | null
          id?: string
          instrument?: string | null
          message?: string | null
          name?: string | null
          phone?: string | null
          preferred_time?: string | null
          program_id?: number | null
          source?: string | null
          status?: Database["public"]["Enums"]["lead_status"]
          student_id?: string | null
          trial_attended_at?: string | null
          trial_booked_at?: string | null
          trial_class_id?: string | null
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
        }
        Update: {
          account_id?: string | null
          age_band?: string | null
          converted_at?: string | null
          created_at?: string
          email?: string | null
          follow_up_on?: string | null
          id?: string
          instrument?: string | null
          message?: string | null
          name?: string | null
          phone?: string | null
          preferred_time?: string | null
          program_id?: number | null
          source?: string | null
          status?: Database["public"]["Enums"]["lead_status"]
          student_id?: string | null
          trial_attended_at?: string | null
          trial_booked_at?: string | null
          trial_class_id?: string | null
          utm_campaign?: string | null
          utm_medium?: string | null
          utm_source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_trial_class_id_fkey"
            columns: ["trial_class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_logs: {
        Row: {
          author_id: string | null
          class_id: string
          covered_notes: string | null
          created_at: string
          id: string
          feedback: string | null
          lesson_id: string | null
          sheet_music_id: string | null
          student_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          class_id: string
          covered_notes?: string | null
          created_at?: string
          id?: string
          feedback?: string | null
          lesson_id?: string | null
          sheet_music_id?: string | null
          student_id: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          class_id?: string
          covered_notes?: string | null
          created_at?: string
          id?: string
          feedback?: string | null
          lesson_id?: string | null
          sheet_music_id?: string | null
          student_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_logs_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_logs_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_logs_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_logs_sheet_music_id_fkey"
            columns: ["sheet_music_id"]
            isOneToOne: false
            referencedRelation: "sheet_music"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_logs_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_progress: {
        Row: {
          completed_at: string
          lesson_id: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          lesson_id: string
          student_id: string
        }
        Update: {
          completed_at?: string
          lesson_id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lesson_progress_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_progress_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      lessons: {
        Row: {
          body: string | null
          id: string
          module_id: string
          resources: NonNullable<Json>
          sort_order: number
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          id?: string
          module_id: string
          resources?: NonNullable<Json>
          sort_order?: number
          title: string
        }
        Update: {
          body?: string | null
          id?: string
          module_id?: string
          resources?: NonNullable<Json>
          sort_order?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "lessons_module_id_fkey"
            columns: ["module_id"]
            isOneToOne: false
            referencedRelation: "modules"
            referencedColumns: ["id"]
          },
        ]
      }
      media: {
        Row: {
          alt_text: string | null
          caption: string | null
          created_at: string
          external_url: string | null
          height: number | null
          id: string
          kind: Database["public"]["Enums"]["media_kind"]
          storage_path: string | null
          uploaded_by: string | null
          width: number | null
        }
        ComputedFields: never
        Insert: {
          alt_text?: string | null
          caption?: string | null
          created_at?: string
          external_url?: string | null
          height?: number | null
          id?: string
          kind: Database["public"]["Enums"]["media_kind"]
          storage_path?: string | null
          uploaded_by?: string | null
          width?: number | null
        }
        Update: {
          alt_text?: string | null
          caption?: string | null
          created_at?: string
          external_url?: string | null
          height?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["media_kind"]
          storage_path?: string | null
          uploaded_by?: string | null
          width?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "media_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      modules: {
        Row: {
          course_id: string
          id: string
          sort_order: number
          title: string
        }
        ComputedFields: never
        Insert: {
          course_id: string
          id?: string
          sort_order?: number
          title: string
        }
        Update: {
          course_id?: string
          id?: string
          sort_order?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "modules_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      order_items: {
        Row: {
          id: string
          order_id: string
          product_id: string
          quantity: number
          unit_price_inr: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          order_id: string
          product_id: string
          quantity?: number
          unit_price_inr: number
        }
        Update: {
          id?: string
          order_id?: string
          product_id?: string
          quantity?: number
          unit_price_inr?: number
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          account_id: string | null
          amount_inr: number
          coupon_id: string | null
          created_at: string
          discount_inr: number
          id: string
          product_id: string | null
          razorpay_payment_id: string | null
          status: Database["public"]["Enums"]["payment_status"]
          subtotal_inr: number | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount_inr: number
          coupon_id?: string | null
          created_at?: string
          discount_inr?: number
          id?: string
          product_id?: string | null
          razorpay_payment_id?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          subtotal_inr?: number | null
        }
        Update: {
          account_id?: string | null
          amount_inr?: number
          coupon_id?: string | null
          created_at?: string
          discount_inr?: number
          id?: string
          product_id?: string | null
          razorpay_payment_id?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
          subtotal_inr?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      payment_allocations: {
        Row: {
          amount_inr: number
          created_at: string
          id: string
          invoice_id: string | null
          is_estimated: boolean
          payment_id: string
          program_id: number | null
          student_id: string
        }
        ComputedFields: never
        Insert: {
          amount_inr: number
          created_at?: string
          id?: string
          invoice_id?: string | null
          is_estimated?: boolean
          payment_id: string
          program_id?: number | null
          student_id: string
        }
        Update: {
          amount_inr?: number
          created_at?: string
          id?: string
          invoice_id?: string | null
          is_estimated?: boolean
          payment_id?: string
          program_id?: number | null
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_allocations_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_allocations_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_allocations_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_allocations_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          account_id: string | null
          amount_inr: number
          bank_account: string | null
          bank_ref: string | null
          created_at: string
          description: string | null
          household_id: string | null
          id: string
          import_key: string | null
          invoice_id: string | null
          method: Database["public"]["Enums"]["payment_method"]
          needs_review: boolean
          paid_on: string
          payer_label: string | null
          program_id: number | null
          razorpay_event_id: string | null
          razorpay_payment_id: string | null
          source: Database["public"]["Enums"]["payment_source"]
          status: Database["public"]["Enums"]["payment_status"]
          student_id: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          amount_inr: number
          bank_account?: string | null
          bank_ref?: string | null
          created_at?: string
          description?: string | null
          household_id?: string | null
          id?: string
          import_key?: string | null
          invoice_id?: string | null
          method?: Database["public"]["Enums"]["payment_method"]
          needs_review?: boolean
          paid_on: string
          payer_label?: string | null
          program_id?: number | null
          razorpay_event_id?: string | null
          razorpay_payment_id?: string | null
          source?: Database["public"]["Enums"]["payment_source"]
          status?: Database["public"]["Enums"]["payment_status"]
          student_id?: string | null
        }
        Update: {
          account_id?: string | null
          amount_inr?: number
          bank_account?: string | null
          bank_ref?: string | null
          created_at?: string
          description?: string | null
          household_id?: string | null
          id?: string
          import_key?: string | null
          invoice_id?: string | null
          method?: Database["public"]["Enums"]["payment_method"]
          needs_review?: boolean
          paid_on?: string
          payer_label?: string | null
          program_id?: number | null
          razorpay_event_id?: string | null
          razorpay_payment_id?: string | null
          source?: Database["public"]["Enums"]["payment_source"]
          status?: Database["public"]["Enums"]["payment_status"]
          student_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          beta_ends_at: string | null
          beta_price_inr: number | null
          beta_starts_at: string | null
          billing_period_months: number
          created_at: string
          currency: string
          id: number
          is_active: boolean
          is_popular: boolean
          list_price_inr: number | null
          name: string
          reschedule_notice_hours: number
          reschedules_per_month: number
          session_duration_min: number
          sessions_per_month: number
          slug: string
          sort_order: number
          type: Database["public"]["Enums"]["plan_type"]
          updated_at: string
          was_price_inr: number | null
        }
        ComputedFields: never
        Insert: {
          beta_ends_at?: string | null
          beta_price_inr?: number | null
          beta_starts_at?: string | null
          billing_period_months?: number
          created_at?: string
          currency?: string
          id?: never
          is_active?: boolean
          is_popular?: boolean
          list_price_inr?: number | null
          name: string
          reschedule_notice_hours?: number
          reschedules_per_month?: number
          session_duration_min?: number
          sessions_per_month?: number
          slug: string
          sort_order?: number
          type: Database["public"]["Enums"]["plan_type"]
          updated_at?: string
          was_price_inr?: number | null
        }
        Update: {
          beta_ends_at?: string | null
          beta_price_inr?: number | null
          beta_starts_at?: string | null
          billing_period_months?: number
          created_at?: string
          currency?: string
          id?: never
          is_active?: boolean
          is_popular?: boolean
          list_price_inr?: number | null
          name?: string
          reschedule_notice_hours?: number
          reschedules_per_month?: number
          session_duration_min?: number
          sessions_per_month?: number
          slug?: string
          sort_order?: number
          type?: Database["public"]["Enums"]["plan_type"]
          updated_at?: string
          was_price_inr?: number | null
        }
        Relationships: []
      }
      portal_invites: {
        Row: {
          channel: Database["public"]["Enums"]["invite_channel"]
          claimed_at: string | null
          claimed_by: string | null
          created_at: string
          created_by: string | null
          expires_at: string
          household_id: string
          id: string
          revoked_at: string | null
          sent_to: string
          token_hash: string
        }
        ComputedFields: never
        Insert: {
          channel: Database["public"]["Enums"]["invite_channel"]
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          household_id: string
          id?: string
          revoked_at?: string | null
          sent_to: string
          token_hash: string
        }
        Update: {
          channel?: Database["public"]["Enums"]["invite_channel"]
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string
          created_by?: string | null
          expires_at?: string
          household_id?: string
          id?: string
          revoked_at?: string | null
          sent_to?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "portal_invites_claimed_by_fkey"
            columns: ["claimed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "portal_invites_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          author_id: string | null
          body: string | null
          category: string | null
          cover_media_id: string | null
          created_at: string
          excerpt: string | null
          id: string
          publish_at: string | null
          seo_description: string | null
          seo_title: string | null
          slug: string
          status: Database["public"]["Enums"]["post_status"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body?: string | null
          category?: string | null
          cover_media_id?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          publish_at?: string | null
          seo_description?: string | null
          seo_title?: string | null
          slug: string
          status?: Database["public"]["Enums"]["post_status"]
          title: string
          updated_at?: string
        }
        Update: {
          author_id?: string | null
          body?: string | null
          category?: string | null
          cover_media_id?: string | null
          created_at?: string
          excerpt?: string | null
          id?: string
          publish_at?: string | null
          seo_description?: string | null
          seo_title?: string | null
          slug?: string
          status?: Database["public"]["Enums"]["post_status"]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_cover_media_id_fkey"
            columns: ["cover_media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          created_at: string
          description: string | null
          file_path: string | null
          id: string
          is_active: boolean
          kind: Database["public"]["Enums"]["product_kind"]
          media_id: string | null
          name: string
          price_inr: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          file_path?: string | null
          id?: string
          is_active?: boolean
          kind?: Database["public"]["Enums"]["product_kind"]
          media_id?: string | null
          name: string
          price_inr: number
        }
        Update: {
          created_at?: string
          description?: string | null
          file_path?: string | null
          id?: string
          is_active?: boolean
          kind?: Database["public"]["Enums"]["product_kind"]
          media_id?: string | null
          name?: string
          price_inr?: number
        }
        Relationships: [
          {
            foreignKeyName: "products_media_id_fkey"
            columns: ["media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          deleted_at: string | null
          deletion_requested_at: string | null
          email: string | null
          full_name: string | null
          id: string
          phone: string | null
          role: Database["public"]["Enums"]["user_role"]
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          deletion_requested_at?: string | null
          email?: string | null
          full_name?: string | null
          id: string
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          timezone?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          deletion_requested_at?: string | null
          email?: string | null
          full_name?: string | null
          id?: string
          phone?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          timezone?: string
          updated_at?: string
        }
        Relationships: []
      }
      programs: {
        Row: {
          category: Database["public"]["Enums"]["program_category"]
          has_getting_started: boolean
          id: number
          instrument: string | null
          is_active: boolean
          name: string
          slug: string
          sort_order: number
          trial_only: boolean
        }
        ComputedFields: never
        Insert: {
          category?: Database["public"]["Enums"]["program_category"]
          has_getting_started?: boolean
          id?: never
          instrument?: string | null
          is_active?: boolean
          name: string
          slug: string
          sort_order?: number
          trial_only?: boolean
        }
        Update: {
          category?: Database["public"]["Enums"]["program_category"]
          has_getting_started?: boolean
          id?: never
          instrument?: string | null
          is_active?: boolean
          name?: string
          slug?: string
          sort_order?: number
          trial_only?: boolean
        }
        Relationships: []
      }
      recordings: {
        Row: {
          class_id: string
          created_at: string
          drive_url: string
          id: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          class_id: string
          created_at?: string
          drive_url: string
          id?: string
          student_id: string
        }
        Update: {
          class_id?: string
          created_at?: string
          drive_url?: string
          id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recordings_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recordings_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      reschedule_requests: {
        Row: {
          class_id: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          reason: string | null
          requested_by: string | null
          requested_slot: string
          status: Database["public"]["Enums"]["request_status"]
          student_id: string
        }
        ComputedFields: never
        Insert: {
          class_id: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          reason?: string | null
          requested_by?: string | null
          requested_slot: string
          status?: Database["public"]["Enums"]["request_status"]
          student_id: string
        }
        Update: {
          class_id?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          reason?: string | null
          requested_by?: string | null
          requested_slot?: string
          status?: Database["public"]["Enums"]["request_status"]
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reschedule_requests_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reschedule_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reschedule_requests_requested_by_fkey"
            columns: ["requested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reschedule_requests_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      school_settings: {
        Row: {
          is_public: boolean
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          is_public?: boolean
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          is_public?: boolean
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "school_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sheet_music: {
        Row: {
          archived_at: string | null
          backing_audio_path: string | null
          backing_video_url: string | null
          body: string | null
          code: string
          composer: string | null
          created_at: string
          created_by: string | null
          demo_video_url: string | null
          description: string
          difficulty: string | null
          duplicated_from: string | null
          id: string
          instrument: string
          pdf_path: string | null
          score_url: string | null
          sort_order: number
          tags: string[]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          backing_audio_path?: string | null
          backing_video_url?: string | null
          body?: string | null
          code?: string
          composer?: string | null
          created_at?: string
          created_by?: string | null
          demo_video_url?: string | null
          description?: string
          difficulty?: string | null
          duplicated_from?: string | null
          id?: string
          instrument: string
          pdf_path?: string | null
          score_url?: string | null
          sort_order?: number
          tags?: string[]
          title: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          backing_audio_path?: string | null
          backing_video_url?: string | null
          body?: string | null
          code?: string
          composer?: string | null
          created_at?: string
          created_by?: string | null
          demo_video_url?: string | null
          description?: string
          difficulty?: string | null
          duplicated_from?: string | null
          id?: string
          instrument?: string
          pdf_path?: string | null
          score_url?: string | null
          sort_order?: number
          tags?: string[]
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sheet_music_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sheet_music_duplicated_from_fkey"
            columns: ["duplicated_from"]
            isOneToOne: false
            referencedRelation: "sheet_music"
            referencedColumns: ["id"]
          },
        ]
      }
      sheet_music_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          id: string
          note: string | null
          sheet_music_id: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          id?: string
          note?: string | null
          sheet_music_id: string
          student_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          id?: string
          note?: string | null
          sheet_music_id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sheet_music_assignments_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sheet_music_assignments_sheet_music_id_fkey"
            columns: ["sheet_music_id"]
            isOneToOne: false
            referencedRelation: "sheet_music"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sheet_music_assignments_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      sheet_music_plan_assignments: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          id: string
          plan_id: number | null
          sheet_music_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          id?: string
          plan_id?: number | null
          sheet_music_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          id?: string
          plan_id?: number | null
          sheet_music_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sheet_music_plan_assignments_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sheet_music_plan_assignments_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sheet_music_plan_assignments_sheet_music_id_fkey"
            columns: ["sheet_music_id"]
            isOneToOne: false
            referencedRelation: "sheet_music"
            referencedColumns: ["id"]
          },
        ]
      }
      sheet_music_progress: {
        Row: {
          completed_at: string
          sheet_music_id: string
          student_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          sheet_music_id: string
          student_id: string
        }
        Update: {
          completed_at?: string
          sheet_music_id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sheet_music_progress_sheet_music_id_fkey"
            columns: ["sheet_music_id"]
            isOneToOne: false
            referencedRelation: "sheet_music"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sheet_music_progress_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      sheet_music_sources: {
        Row: {
          google_doc_id: string
          last_imported_at: string | null
          sheet_music_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          google_doc_id: string
          last_imported_at?: string | null
          sheet_music_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          google_doc_id?: string
          last_imported_at?: string | null
          sheet_music_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sheet_music_sources_sheet_music_id_fkey"
            columns: ["sheet_music_id"]
            isOneToOne: true
            referencedRelation: "sheet_music"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sheet_music_sources_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      site_content: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "site_content_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      student_months: {
        Row: {
          amount_inr: number | null
          lessons_attended: number | null
          lessons_scheduled: number | null
          month: string
          note: string | null
          student_id: string
        }
        ComputedFields: never
        Insert: {
          amount_inr?: number | null
          lessons_attended?: number | null
          lessons_scheduled?: number | null
          month: string
          note?: string | null
          student_id: string
        }
        Update: {
          amount_inr?: number | null
          lessons_attended?: number | null
          lessons_scheduled?: number | null
          month?: string
          note?: string | null
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_months_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_notes: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          noted_on: string | null
          student_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          noted_on?: string | null
          student_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          noted_on?: string | null
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "student_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_notes_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      student_slots: {
        Row: {
          created_at: string
          duration_min: number
          id: string
          meet_url: string | null
          program_id: number | null
          start_time: string
          student_id: string
          teacher_id: string | null
          timezone: string
          valid_from: string
          valid_to: string | null
          weekday: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_min?: number
          id?: string
          meet_url?: string | null
          program_id?: number | null
          start_time: string
          student_id: string
          teacher_id?: string | null
          timezone?: string
          valid_from?: string
          valid_to?: string | null
          weekday: number
        }
        Update: {
          created_at?: string
          duration_min?: number
          id?: string
          meet_url?: string | null
          program_id?: number | null
          start_time?: string
          student_id?: string
          teacher_id?: string | null
          timezone?: string
          valid_from?: string
          valid_to?: string | null
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "student_slots_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_slots_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "student_slots_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      students: {
        Row: {
          account_id: string | null
          age_band: string | null
          classes_per_month: number | null
          consent_given_by: string | null
          consent_recording: boolean
          consent_recording_at: string | null
          consent_showcase: boolean
          consent_showcase_at: string | null
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          fee_per_class_inr: number | null
          first_contact_on: string | null
          full_name: string
          goals: string | null
          grade: string | null
          guardian_name: string | null
          household_id: string | null
          id: string
          interested_program_ids: number[]
          instagram: string | null
          legacy_key: string | null
          level: string | null
          location: string | null
          monthly_fee_inr: number | null
          needs_review: boolean
          program_id: number | null
          recheck_on: string | null
          session_duration_min: number | null
          source: string
          status: Database["public"]["Enums"]["student_status"]
          timezone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          age_band?: string | null
          classes_per_month?: number | null
          consent_given_by?: string | null
          consent_recording?: boolean
          consent_recording_at?: string | null
          consent_showcase?: boolean
          consent_showcase_at?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          fee_per_class_inr?: number | null
          first_contact_on?: string | null
          full_name: string
          goals?: string | null
          grade?: string | null
          guardian_name?: string | null
          household_id?: string | null
          id?: string
          interested_program_ids?: number[]
          instagram?: string | null
          legacy_key?: string | null
          level?: string | null
          location?: string | null
          monthly_fee_inr?: number | null
          needs_review?: boolean
          program_id?: number | null
          recheck_on?: string | null
          session_duration_min?: number | null
          source?: string
          status?: Database["public"]["Enums"]["student_status"]
          timezone?: string
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          age_band?: string | null
          classes_per_month?: number | null
          consent_given_by?: string | null
          consent_recording?: boolean
          consent_recording_at?: string | null
          consent_showcase?: boolean
          consent_showcase_at?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          fee_per_class_inr?: number | null
          first_contact_on?: string | null
          full_name?: string
          goals?: string | null
          grade?: string | null
          guardian_name?: string | null
          household_id?: string | null
          id?: string
          interested_program_ids?: number[]
          instagram?: string | null
          legacy_key?: string | null
          level?: string | null
          location?: string | null
          monthly_fee_inr?: number | null
          needs_review?: boolean
          program_id?: number | null
          recheck_on?: string | null
          session_duration_min?: number | null
          source?: string
          status?: Database["public"]["Enums"]["student_status"]
          timezone?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "students_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "students_consent_given_by_fkey"
            columns: ["consent_given_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "students_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "students_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          account_id: string | null
          billing_mode: Database["public"]["Enums"]["billing_mode"]
          cancel_at_period_end: boolean
          cancel_reason: string | null
          cancelled_at: string | null
          coupon_id: string | null
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          custom_price_inr: number | null
          household_id: string | null
          id: string
          locked_price_inr: number | null
          paused_until: string | null
          plan_id: number
          preferred_times: string[]
          price_locked_until: string | null
          razorpay_subscription_id: string | null
          status: Database["public"]["Enums"]["subscription_status"]
          student_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          billing_mode?: Database["public"]["Enums"]["billing_mode"]
          cancel_at_period_end?: boolean
          cancel_reason?: string | null
          cancelled_at?: string | null
          coupon_id?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          custom_price_inr?: number | null
          household_id?: string | null
          id?: string
          locked_price_inr?: number | null
          paused_until?: string | null
          plan_id: number
          preferred_times?: string[]
          price_locked_until?: string | null
          razorpay_subscription_id?: string | null
          status?: Database["public"]["Enums"]["subscription_status"]
          student_id?: string | null
          updated_at?: string
        }
        Update: {
          account_id?: string | null
          billing_mode?: Database["public"]["Enums"]["billing_mode"]
          cancel_at_period_end?: boolean
          cancel_reason?: string | null
          cancelled_at?: string | null
          coupon_id?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          custom_price_inr?: number | null
          household_id?: string | null
          id?: string
          locked_price_inr?: number | null
          paused_until?: string | null
          plan_id?: number
          preferred_times?: string[]
          price_locked_until?: string | null
          razorpay_subscription_id?: string | null
          status?: Database["public"]["Enums"]["subscription_status"]
          student_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_coupon_id_fkey"
            columns: ["coupon_id"]
            isOneToOne: false
            referencedRelation: "coupons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_household_id_fkey"
            columns: ["household_id"]
            isOneToOne: false
            referencedRelation: "households"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
      teacher_availability: {
        Row: {
          created_at: string
          end_time: string
          id: string
          is_active: boolean
          start_time: string
          teacher_id: string
          timezone: string
          valid_from: string | null
          valid_to: string | null
          weekday: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_time: string
          id?: string
          is_active?: boolean
          start_time: string
          teacher_id: string
          timezone?: string
          valid_from?: string | null
          valid_to?: string | null
          weekday: number
        }
        Update: {
          created_at?: string
          end_time?: string
          id?: string
          is_active?: boolean
          start_time?: string
          teacher_id?: string
          timezone?: string
          valid_from?: string | null
          valid_to?: string | null
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "teacher_availability_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "teachers"
            referencedColumns: ["id"]
          },
        ]
      }
      teachers: {
        Row: {
          bio: string | null
          created_at: string
          id: string
          instruments: string[]
          intro_video_url: string | null
          is_public: boolean
          name: string
          photo_media_id: string | null
          profile_id: string | null
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          created_at?: string
          id?: string
          instruments?: string[]
          intro_video_url?: string | null
          is_public?: boolean
          name: string
          photo_media_id?: string | null
          profile_id?: string | null
          sort_order?: number
        }
        Update: {
          bio?: string | null
          created_at?: string
          id?: string
          instruments?: string[]
          intro_video_url?: string | null
          is_public?: boolean
          name?: string
          photo_media_id?: string | null
          profile_id?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "teachers_photo_media_id_fkey"
            columns: ["photo_media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "teachers_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      testimonials: {
        Row: {
          account_id: string | null
          author_label: string
          body: string
          created_at: string
          id: string
          is_published: boolean
          photo_media_id: string | null
          program_id: number | null
          rating: number
          sort_order: number
          student_id: string | null
          video_url: string | null
        }
        ComputedFields: never
        Insert: {
          account_id?: string | null
          author_label: string
          body: string
          created_at?: string
          id?: string
          is_published?: boolean
          photo_media_id?: string | null
          program_id?: number | null
          rating: number
          sort_order?: number
          student_id?: string | null
          video_url?: string | null
        }
        Update: {
          account_id?: string | null
          author_label?: string
          body?: string
          created_at?: string
          id?: string
          is_published?: boolean
          photo_media_id?: string | null
          program_id?: number | null
          rating?: number
          sort_order?: number
          student_id?: string | null
          video_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "testimonials_account_id_fkey"
            columns: ["account_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "testimonials_photo_media_id_fkey"
            columns: ["photo_media_id"]
            isOneToOne: false
            referencedRelation: "media"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "testimonials_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "programs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "testimonials_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "students"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      add_family_student: {
        Args: {
          p_age_band?: string
          p_full_name: string
          p_goals?: string
          p_program_id?: number
        }
        Returns: string
      }
      admin_create_class: {
        Args: {
          p_duration_min: number
          p_kind: Database["public"]["Enums"]["class_kind"]
          p_meet_url?: string
          p_program_id?: number
          p_starts_at: string
          p_student_id: string
          p_teacher_id?: string
        }
        Returns: string
      }
      admin_create_portal_invite: {
        Args: {
          p_channel: Database["public"]["Enums"]["invite_channel"]
          p_household_id: string
          p_sent_to: string
        }
        Returns: string
      }
      admin_curriculum_reach: {
        Args: {
          p_grade?: string
          p_plan_id?: number
        }
        Returns: number
      }
      admin_duplicate_sheet_music: {
        Args: {
          p_id: string
        }
        Returns: string
      }
      admin_generate_classes: {
        Args: {
          p_from: string
          p_to: string
        }
        Returns: {
          created: number
          skipped: number
        }[]
      }
      admin_month_summary: {
        Args: {
          p_month: string
        }
        Returns: {
          attended: number
          credited: number
          included: number
          invoiced_inr: number
          late_cancelled: number
          missed: number
          open_invoices: number
          paid_inr: number
          student_id: string
          upcoming: number
        }[]
      }
      admin_record_payment: {
        Args: {
          p: Json
        }
        Returns: string
      }
      admin_reschedule_class: {
        Args: {
          p_class_id: string
          p_duration_min?: number
          p_meet_url?: string
          p_request_id?: string
          p_starts_at: string
        }
        Returns: string
      }
      admin_set_class_outcome: {
        Args: {
          p_class_id: string
          p_outcome: string
          p_reason?: string
        }
        Returns: string
      }
      admin_save_class_note: {
        Args: {
          p_class_id: string
          p_covered?: string
          p_feedback?: string
          p_practice_details?: string
          p_practice_due?: string
          p_practice_title?: string
          p_sheet_music_id?: string
          p_student_id: string
        }
        Returns: string
      }
      admin_set_curriculum: {
        Args: {
          p_grade?: string
          p_lesson_ids: string[]
          p_plan_id?: number
        }
        Returns: number
      }
      admin_set_order: {
        Args: {
          p_ids: string[]
          p_kind: string
        }
        Returns: number
      }
      admin_sheet_music_reach: {
        Args: {
          p_id: string
        }
        Returns: {
          full_name: string
          plan_id: number
          status: Database["public"]["Enums"]["student_status"]
          student_id: string
        }[]
      }
      claim_portal_invite: {
        Args: {
          p_token: string
        }
        Returns: string
      }
      family_curriculum: {
        Args: {
          p_student_id: string
        }
        Returns: {
          sheet_music_id: string
          step: number
        }[]
      }
      family_sheet_music: {
        Args: never
        Returns: {
          assigned_at: string
          note: string
          sheet_music_id: string
          student_id: string
          via: string
        }[]
      }
      my_access: {
        Args: never
        Returns: {
          role: Database["public"]["Enums"]["user_role"]
          student_count: number
          tier: string
        }[]
      }
      payment_instructions: {
        Args: never
        Returns: Json
      }
      peek_portal_invite: {
        Args: {
          p_token: string
        }
        Returns: {
          family_name: string
          state: string
        }[]
      }
      portal_request: {
        Args: {
          p_kind: string
          p_message?: string
          p_plan_id?: number
          p_preferred_time?: string
          p_student_id: string
        }
        Returns: string
      }
      report_invoice_paid: {
        Args: {
          p_invoice_id: string
          p_reference?: string
        }
        Returns: undefined
      }
      request_reschedule: {
        Args: {
          p_class_id: string
          p_reason?: string
          p_requested_slot: string
          p_student_id: string
        }
        Returns: string
      }
      reschedule_options: {
        Args: {
          p_class_id: string
        }
        Returns: {
          starts_at: string
        }[]
      }
      school_timetable: {
        Args: {
          p_from: string
          p_to: string
        }
        Returns: {
          duration_min: number
          id: string
          program_name: string
          starts_at: string
          teacher_name: string
          title: string
        }[]
      }
      sessions_used: {
        Args: {
          p_from: string
          p_student_id: string
          p_to: string
        }
        Returns: number
      }
      set_lesson_done: {
        Args: {
          p_done: boolean
          p_sheet_music_id: string
          p_student_id: string
        }
        Returns: undefined
      }
      submit_enquiry: {
        Args: {
          p_age_band?: string
          p_email?: string
          p_instrument?: string
          p_kind: string
          p_message?: string
          p_name: string
          p_phone: string
          p_preferred_time?: string
        }
        Returns: string
      }
      submit_homework: {
        Args: {
          p_homework_id: string
          p_note: string
        }
        Returns: undefined
      }
      withdraw_reschedule_request: {
        Args: {
          p_request_id: string
        }
        Returns: undefined
      }
    }
    Enums: {
      attendance_status:
        | "scheduled"
        | "attended"
        | "no_show"
        | "cancelled_by_nxd"
        | "cancelled_by_student"
      batch_member_status: "active" | "waitlisted" | "left"
      billing_mode: "manual" | "razorpay"
      class_kind: "batch" | "one_on_one" | "trial"
      class_status:
        | "scheduled"
        | "completed"
        | "cancelled_by_nxd"
        | "cancelled_by_student"
      discount_kind: "percent" | "flat"
      invite_channel: "email" | "whatsapp"
      invoice_status:
        | "draft"
        | "open"
        | "paid"
        | "partially_paid"
        | "void"
        | "uncollectible"
      lead_status: "new" | "contacted" | "trial" | "won" | "lost"
      media_kind: "image" | "video" | "external_video" | "file"
      payment_method:
        | "razorpay"
        | "upi"
        | "bank_transfer"
        | "card"
        | "cash"
        | "other"
      payment_source: "razorpay" | "manual" | "bank_import" | "sheet_import"
      payment_status: "pending" | "succeeded" | "failed" | "refunded"
      plan_type: "free" | "batch" | "one_on_one"
      post_status: "draft" | "scheduled" | "published" | "archived"
      product_kind: "digital" | "physical"
      program_category: "music" | "fitness" | "other"
      reminder_channel: "whatsapp_manual" | "whatsapp_api" | "email"
      request_status: "pending" | "approved" | "denied" | "withdrawn"
      student_status:
        | "lead"
        | "trial"
        | "active"
        | "paused"
        | "payment_pending"
        | "recheck"
        | "inactive"
      subscription_status:
        | "trialing"
        | "active"
        | "past_due"
        | "paused"
        | "cancelled"
        | "expired"
      user_role: "client" | "teacher" | "admin"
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
      attendance_status: [
        "scheduled",
        "attended",
        "no_show",
        "cancelled_by_nxd",
        "cancelled_by_student",
      ],
      batch_member_status: ["active", "waitlisted", "left"],
      billing_mode: ["manual", "razorpay"],
      class_kind: ["batch", "one_on_one", "trial"],
      class_status: [
        "scheduled",
        "completed",
        "cancelled_by_nxd",
        "cancelled_by_student",
      ],
      discount_kind: ["percent", "flat"],
      invite_channel: ["email", "whatsapp"],
      invoice_status: [
        "draft",
        "open",
        "paid",
        "partially_paid",
        "void",
        "uncollectible",
      ],
      lead_status: ["new", "contacted", "trial", "won", "lost"],
      media_kind: ["image", "video", "external_video", "file"],
      payment_method: [
        "razorpay",
        "upi",
        "bank_transfer",
        "card",
        "cash",
        "other",
      ],
      payment_source: ["razorpay", "manual", "bank_import", "sheet_import"],
      payment_status: ["pending", "succeeded", "failed", "refunded"],
      plan_type: ["free", "batch", "one_on_one"],
      post_status: ["draft", "scheduled", "published", "archived"],
      product_kind: ["digital", "physical"],
      program_category: ["music", "fitness", "other"],
      reminder_channel: ["whatsapp_manual", "whatsapp_api", "email"],
      request_status: ["pending", "approved", "denied", "withdrawn"],
      student_status: [
        "lead",
        "trial",
        "active",
        "paused",
        "payment_pending",
        "recheck",
        "inactive",
      ],
      subscription_status: [
        "trialing",
        "active",
        "past_due",
        "paused",
        "cancelled",
        "expired",
      ],
      user_role: ["client", "teacher", "admin"],
    },
  },
} as const
