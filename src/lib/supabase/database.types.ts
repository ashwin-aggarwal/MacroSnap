
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ai_credentials": {
                  Row: {
                    "created_at": string,"encrypted_key": string,"key_hint": string,"model": string,"provider": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"encrypted_key": string,"key_hint": string,"model": string,"provider": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"encrypted_key"?: string,"key_hint"?: string,"model"?: string,"provider"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_credentials_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"barcode_products": {
                  Row: {
                    "barcode": string,"fetched_at": string,"product": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "barcode": string,"fetched_at"?: string,"product"?: Json | null
                  }
                  Update: {
                    "barcode"?: string,"fetched_at"?: string,"product"?: Json | null
                  }
                  Relationships: [
                    
                  ]
                },"cached_summaries": {
                  Row: {
                    "content": NonNullable<Json>,"created_at": string,"data_revision": number,"id": string,"kind": string,"mode": Database["public"]['Enums']["summary_mode"],"model": string,"prompt_version": string,"provider": string,"question_key": string,"range_end": string,"range_start": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content": NonNullable<Json>,"created_at"?: string,"data_revision": number,"id"?: string,"kind": string,"mode": Database["public"]['Enums']["summary_mode"],"model"?: string,"prompt_version"?: string,"provider"?: string,"question_key"?: string,"range_end": string,"range_start": string,"user_id": string
                  }
                  Update: {
                    "content"?: NonNullable<Json>,"created_at"?: string,"data_revision"?: number,"id"?: string,"kind"?: string,"mode"?: Database["public"]['Enums']["summary_mode"],"model"?: string,"prompt_version"?: string,"provider"?: string,"question_key"?: string,"range_end"?: string,"range_start"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cached_summaries_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"dashboard_layouts": {
                  Row: {
                    "created_at": string,"id": string,"is_active": boolean,"name": string,"preset": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"preset"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"is_active"?: boolean,"name"?: string,"preset"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dashboard_layouts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"dashboard_widgets": {
                  Row: {
                    "config": NonNullable<Json>,"created_at": string,"hidden": boolean,"id": string,"layout_id": string,"position": number,"size": string,"updated_at": string,"user_id": string,"widget_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "config"?: NonNullable<Json>,"created_at"?: string,"hidden"?: boolean,"id"?: string,"layout_id": string,"position"?: number,"size"?: string,"updated_at"?: string,"user_id": string,"widget_type": string
                  }
                  Update: {
                    "config"?: NonNullable<Json>,"created_at"?: string,"hidden"?: boolean,"id"?: string,"layout_id"?: string,"position"?: number,"size"?: string,"updated_at"?: string,"user_id"?: string,"widget_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dashboard_widgets_layout_id_fkey"
      columns: ["layout_id"]
isOneToOne: false
      referencedRelation: "dashboard_layouts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "dashboard_widgets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"food_lookups": {
                  Row: {
                    "created_at": string,"id": string,"kind": string,"outcome": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"kind": string,"outcome": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"kind"?: string,"outcome"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "food_lookups_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"food_references": {
                  Row: {
                    "category": string | null,"data_type": string | null,"description": string,"fetched_at": string,"id": string,"per_100g": NonNullable<Json>,"portions": NonNullable<Json>,"source": string,"source_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string | null,"data_type"?: string | null,"description": string,"fetched_at"?: string,"id": string,"per_100g"?: NonNullable<Json>,"portions"?: NonNullable<Json>,"source": string,"source_id"?: string | null
                  }
                  Update: {
                    "category"?: string | null,"data_type"?: string | null,"description"?: string,"fetched_at"?: string,"id"?: string,"per_100g"?: NonNullable<Json>,"portions"?: NonNullable<Json>,"source"?: string,"source_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"idempotency_records": {
                  Row: {
                    "created_at": string,"key": string,"request_hash": string,"response": NonNullable<Json>,"status_code": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"key": string,"request_hash": string,"response": NonNullable<Json>,"status_code": number,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"key"?: string,"request_hash"?: string,"response"?: NonNullable<Json>,"status_code"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "idempotency_records_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"inference_records": {
                  Row: {
                    "created_at": string,"error_code": string | null,"estimated_cost_usd": number | null,"id": string,"input_tokens": number | null,"latency_ms": number | null,"meal_id": string | null,"model": string,"output_tokens": number | null,"pricing_version": string | null,"provider": string,"purpose": Database["public"]['Enums']["inference_purpose"],"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"error_code"?: string | null,"estimated_cost_usd"?: number | null,"id"?: string,"input_tokens"?: number | null,"latency_ms"?: number | null,"meal_id"?: string | null,"model": string,"output_tokens"?: number | null,"pricing_version"?: string | null,"provider": string,"purpose": Database["public"]['Enums']["inference_purpose"],"status"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"error_code"?: string | null,"estimated_cost_usd"?: number | null,"id"?: string,"input_tokens"?: number | null,"latency_ms"?: number | null,"meal_id"?: string | null,"model"?: string,"output_tokens"?: number | null,"pricing_version"?: string | null,"provider"?: string,"purpose"?: Database["public"]['Enums']["inference_purpose"],"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inference_records_meal_id_fkey"
      columns: ["meal_id"]
isOneToOne: false
      referencedRelation: "meals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inference_records_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ingredient_nutrients": {
                  Row: {
                    "ingredient_id": string,"nutrient_key": string,"source": Database["public"]['Enums']["nutrient_source"],"unit": string,"user_id": string,"value": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ingredient_id": string,"nutrient_key": string,"source"?: Database["public"]['Enums']["nutrient_source"],"unit": string,"user_id": string,"value"?: number | null
                  }
                  Update: {
                    "ingredient_id"?: string,"nutrient_key"?: string,"source"?: Database["public"]['Enums']["nutrient_source"],"unit"?: string,"user_id"?: string,"value"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ingredient_nutrients_ingredient_id_fkey"
      columns: ["ingredient_id"]
isOneToOne: false
      referencedRelation: "meal_ingredients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ingredient_nutrients_nutrient_key_fkey"
      columns: ["nutrient_key"]
isOneToOne: false
      referencedRelation: "nutrients"
      referencedColumns: ["key"]
    },{
      foreignKeyName: "ingredient_nutrients_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"meal_ingredients": {
                  Row: {
                    "created_at": string,"food_reference_id": string | null,"grams": number | null,"grams_source": Database["public"]['Enums']["nutrient_source"],"id": string,"included": boolean,"library_candidates": NonNullable<Json>,"match_candidates": NonNullable<Json>,"match_confidence": number | null,"meal_id": string,"name": string,"portion_note": string | null,"position": number,"quantity": number | null,"saved_food_id": string | null,"saved_food_version": number | null,"unit": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"food_reference_id"?: string | null,"grams"?: number | null,"grams_source"?: Database["public"]['Enums']["nutrient_source"],"id"?: string,"included"?: boolean,"library_candidates"?: NonNullable<Json>,"match_candidates"?: NonNullable<Json>,"match_confidence"?: number | null,"meal_id": string,"name": string,"portion_note"?: string | null,"position"?: number,"quantity"?: number | null,"saved_food_id"?: string | null,"saved_food_version"?: number | null,"unit"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"food_reference_id"?: string | null,"grams"?: number | null,"grams_source"?: Database["public"]['Enums']["nutrient_source"],"id"?: string,"included"?: boolean,"library_candidates"?: NonNullable<Json>,"match_candidates"?: NonNullable<Json>,"match_confidence"?: number | null,"meal_id"?: string,"name"?: string,"portion_note"?: string | null,"position"?: number,"quantity"?: number | null,"saved_food_id"?: string | null,"saved_food_version"?: number | null,"unit"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meal_ingredients_food_reference_id_fkey"
      columns: ["food_reference_id"]
isOneToOne: false
      referencedRelation: "food_references"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_ingredients_meal_id_fkey"
      columns: ["meal_id"]
isOneToOne: false
      referencedRelation: "meals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_ingredients_saved_food_id_fkey"
      columns: ["saved_food_id"]
isOneToOne: false
      referencedRelation: "saved_foods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_ingredients_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"meal_photos": {
                  Row: {
                    "bytes": number | null,"content_type": string,"created_at": string,"height": number | null,"id": string,"meal_id": string | null,"position": number,"sha256": string | null,"storage_path": string,"user_id": string,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bytes"?: number | null,"content_type": string,"created_at"?: string,"height"?: number | null,"id"?: string,"meal_id"?: string | null,"position"?: number,"sha256"?: string | null,"storage_path": string,"user_id": string,"width"?: number | null
                  }
                  Update: {
                    "bytes"?: number | null,"content_type"?: string,"created_at"?: string,"height"?: number | null,"id"?: string,"meal_id"?: string | null,"position"?: number,"sha256"?: string | null,"storage_path"?: string,"user_id"?: string,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "meal_photos_meal_id_fkey"
      columns: ["meal_id"]
isOneToOne: false
      referencedRelation: "meals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_photos_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"meals": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"eaten_at": string,"error_message": string | null,"estimation": NonNullable<Json>,"id": string,"inference_record_id": string | null,"is_demo": boolean,"local_date": string,"local_time": string,"meal_type": string | null,"notes": string | null,"portion_multiplier": number,"review_status": Database["public"]['Enums']["review_status"],"saved_food_id": string | null,"source": Database["public"]['Enums']["meal_source"],"status": Database["public"]['Enums']["meal_status"],"timezone": string,"title": string,"totals": NonNullable<Json>,"updated_at": string,"user_context": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"eaten_at"?: string,"error_message"?: string | null,"estimation"?: NonNullable<Json>,"id"?: string,"inference_record_id"?: string | null,"is_demo"?: boolean,"local_date": string,"local_time": string,"meal_type"?: string | null,"notes"?: string | null,"portion_multiplier"?: number,"review_status"?: Database["public"]['Enums']["review_status"],"saved_food_id"?: string | null,"source"?: Database["public"]['Enums']["meal_source"],"status"?: Database["public"]['Enums']["meal_status"],"timezone"?: string,"title"?: string,"totals"?: NonNullable<Json>,"updated_at"?: string,"user_context"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"eaten_at"?: string,"error_message"?: string | null,"estimation"?: NonNullable<Json>,"id"?: string,"inference_record_id"?: string | null,"is_demo"?: boolean,"local_date"?: string,"local_time"?: string,"meal_type"?: string | null,"notes"?: string | null,"portion_multiplier"?: number,"review_status"?: Database["public"]['Enums']["review_status"],"saved_food_id"?: string | null,"source"?: Database["public"]['Enums']["meal_source"],"status"?: Database["public"]['Enums']["meal_status"],"timezone"?: string,"title"?: string,"totals"?: NonNullable<Json>,"updated_at"?: string,"user_context"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meals_inference_fk"
      columns: ["inference_record_id"]
isOneToOne: false
      referencedRelation: "inference_records"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meals_saved_food_fk"
      columns: ["saved_food_id"]
isOneToOne: false
      referencedRelation: "saved_foods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meals_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"nutrient_reference_values": {
                  Row: {
                    "id": string,"kind": string,"nutrient_key": string,"population": string,"source_url": string | null,"source_version": string | null,"system": string,"system_name": string,"unit": string,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"kind"?: string,"nutrient_key": string,"population"?: string,"source_url"?: string | null,"source_version"?: string | null,"system": string,"system_name": string,"unit": string,"value": number
                  }
                  Update: {
                    "id"?: string,"kind"?: string,"nutrient_key"?: string,"population"?: string,"source_url"?: string | null,"source_version"?: string | null,"system"?: string,"system_name"?: string,"unit"?: string,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "nutrient_reference_values_nutrient_key_fkey"
      columns: ["nutrient_key"]
isOneToOne: false
      referencedRelation: "nutrients"
      referencedColumns: ["key"]
    }
                  ]
                },"nutrients": {
                  Row: {
                    "category": string,"decimals": number,"description": string | null,"display_order": number,"key": string,"name": string,"short_name": string,"unit": string,"usda_nutrient_ids": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"decimals"?: number,"description"?: string | null,"display_order": number,"key": string,"name": string,"short_name": string,"unit": string,"usda_nutrient_ids"?: (number)[]
                  }
                  Update: {
                    "category"?: string,"decimals"?: number,"description"?: string | null,"display_order"?: number,"key"?: string,"name"?: string,"short_name"?: string,"unit"?: string,"usda_nutrient_ids"?: (number)[]
                  }
                  Relationships: [
                    
                  ]
                },"nutrition_documents": {
                  Row: {
                    "body": string | null,"created_at": string,"file_paths": (string)[],"foods": NonNullable<Json>,"has_more": boolean,"id": string,"kind": string,"notes": string | null,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"file_paths"?: (string)[],"foods"?: NonNullable<Json>,"has_more"?: boolean,"id"?: string,"kind": string,"notes"?: string | null,"title": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"file_paths"?: (string)[],"foods"?: NonNullable<Json>,"has_more"?: boolean,"id"?: string,"kind"?: string,"notes"?: string | null,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "nutrition_documents_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"data_revision": number,"display_name": string | null,"id": string,"onboarding_completed": boolean,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"data_revision"?: number,"display_name"?: string | null,"id": string,"onboarding_completed"?: boolean,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"data_revision"?: number,"display_name"?: string | null,"id"?: string,"onboarding_completed"?: boolean,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"rate_limits": {
                  Row: {
                    "hits": number,"key": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "hits"?: number,"key": string,"window_start"?: string
                  }
                  Update: {
                    "hits"?: number,"key"?: string,"window_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"saved_food_ingredients": {
                  Row: {
                    "food_reference_id": string | null,"grams": number | null,"id": string,"name": string,"nutrients": NonNullable<Json>,"position": number,"quantity": number | null,"saved_food_id": string,"unit": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "food_reference_id"?: string | null,"grams"?: number | null,"id"?: string,"name": string,"nutrients"?: NonNullable<Json>,"position"?: number,"quantity"?: number | null,"saved_food_id": string,"unit"?: string | null,"user_id": string
                  }
                  Update: {
                    "food_reference_id"?: string | null,"grams"?: number | null,"id"?: string,"name"?: string,"nutrients"?: NonNullable<Json>,"position"?: number,"quantity"?: number | null,"saved_food_id"?: string,"unit"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_food_ingredients_food_reference_id_fkey"
      columns: ["food_reference_id"]
isOneToOne: false
      referencedRelation: "food_references"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_food_ingredients_saved_food_id_fkey"
      columns: ["saved_food_id"]
isOneToOne: false
      referencedRelation: "saved_foods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_food_ingredients_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_food_versions": {
                  Row: {
                    "id": string,"replaced_at": string,"saved_food_id": string,"snapshot": NonNullable<Json>,"user_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"replaced_at"?: string,"saved_food_id": string,"snapshot": NonNullable<Json>,"user_id": string,"version": number
                  }
                  Update: {
                    "id"?: string,"replaced_at"?: string,"saved_food_id"?: string,"snapshot"?: NonNullable<Json>,"user_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_food_versions_saved_food_id_fkey"
      columns: ["saved_food_id"]
isOneToOne: false
      referencedRelation: "saved_foods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_food_versions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_foods": {
                  Row: {
                    "aliases": (string)[],"barcode": string | null,"brand": string | null,"created_at": string,"data_source": string,"id": string,"is_favorite": boolean,"is_staple": boolean,"kind": Database["public"]['Enums']["saved_food_kind"],"label_photo_path": string | null,"last_used_at": string | null,"name": string,"notes": string | null,"nutrients": NonNullable<Json>,"serving_amount": number | null,"serving_grams": number | null,"serving_label": string,"serving_ml": number | null,"serving_unit": string | null,"servings_per_recipe": number,"source_detail": NonNullable<Json>,"source_meal_id": string | null,"updated_at": string,"use_count": number,"user_id": string,"verified_at": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "aliases"?: (string)[],"barcode"?: string | null,"brand"?: string | null,"created_at"?: string,"data_source"?: string,"id"?: string,"is_favorite"?: boolean,"is_staple"?: boolean,"kind"?: Database["public"]['Enums']["saved_food_kind"],"label_photo_path"?: string | null,"last_used_at"?: string | null,"name": string,"notes"?: string | null,"nutrients"?: NonNullable<Json>,"serving_amount"?: number | null,"serving_grams"?: number | null,"serving_label"?: string,"serving_ml"?: number | null,"serving_unit"?: string | null,"servings_per_recipe"?: number,"source_detail"?: NonNullable<Json>,"source_meal_id"?: string | null,"updated_at"?: string,"use_count"?: number,"user_id": string,"verified_at"?: string | null,"version"?: number
                  }
                  Update: {
                    "aliases"?: (string)[],"barcode"?: string | null,"brand"?: string | null,"created_at"?: string,"data_source"?: string,"id"?: string,"is_favorite"?: boolean,"is_staple"?: boolean,"kind"?: Database["public"]['Enums']["saved_food_kind"],"label_photo_path"?: string | null,"last_used_at"?: string | null,"name"?: string,"notes"?: string | null,"nutrients"?: NonNullable<Json>,"serving_amount"?: number | null,"serving_grams"?: number | null,"serving_label"?: string,"serving_ml"?: number | null,"serving_unit"?: string | null,"servings_per_recipe"?: number,"source_detail"?: NonNullable<Json>,"source_meal_id"?: string | null,"updated_at"?: string,"use_count"?: number,"user_id"?: string,"verified_at"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_foods_source_meal_id_fkey"
      columns: ["source_meal_id"]
isOneToOne: false
      referencedRelation: "meals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "saved_foods_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"shortcut_credentials": {
                  Row: {
                    "created_at": string,"id": string,"last_used_at": string | null,"name": string,"revoked_at": string | null,"scopes": (string)[],"token_hash": string,"token_prefix": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"last_used_at"?: string | null,"name": string,"revoked_at"?: string | null,"scopes"?: (string)[],"token_hash": string,"token_prefix": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"last_used_at"?: string | null,"name"?: string,"revoked_at"?: string | null,"scopes"?: (string)[],"token_hash"?: string,"token_prefix"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "shortcut_credentials_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"usda_queries": {
                  Row: {
                    "fetched_at": string,"food_ids": (string)[],"query": string
                  }
                  ComputedFields: never
                  Insert: {
                    "fetched_at"?: string,"food_ids"?: (string)[],"query": string
                  }
                  Update: {
                    "fetched_at"?: string,"food_ids"?: (string)[],"query"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_preferences": {
                  Row: {
                    "ai_provider": string | null,"cloud_summaries_opt_in": boolean,"created_at": string,"custom_targets": NonNullable<Json>,"daily_request_limit": number,"enabled_nutrients": (string)[],"local_ai_model": string | null,"meal_type_boundaries": NonNullable<Json>,"monthly_spend_limit_usd": number,"reference_system": string,"review_before_save": boolean,"show_calories": boolean,"summary_mode": Database["public"]['Enums']["summary_mode"],"theme": string,"updated_at": string,"user_id": string,"view_settings": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_provider"?: string | null,"cloud_summaries_opt_in"?: boolean,"created_at"?: string,"custom_targets"?: NonNullable<Json>,"daily_request_limit"?: number,"enabled_nutrients"?: (string)[],"local_ai_model"?: string | null,"meal_type_boundaries"?: NonNullable<Json>,"monthly_spend_limit_usd"?: number,"reference_system"?: string,"review_before_save"?: boolean,"show_calories"?: boolean,"summary_mode"?: Database["public"]['Enums']["summary_mode"],"theme"?: string,"updated_at"?: string,"user_id": string,"view_settings"?: NonNullable<Json>
                  }
                  Update: {
                    "ai_provider"?: string | null,"cloud_summaries_opt_in"?: boolean,"created_at"?: string,"custom_targets"?: NonNullable<Json>,"daily_request_limit"?: number,"enabled_nutrients"?: (string)[],"local_ai_model"?: string | null,"meal_type_boundaries"?: NonNullable<Json>,"monthly_spend_limit_usd"?: number,"reference_system"?: string,"review_before_save"?: boolean,"show_calories"?: boolean,"summary_mode"?: Database["public"]['Enums']["summary_mode"],"theme"?: string,"updated_at"?: string,"user_id"?: string,"view_settings"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_preferences_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "delete_own_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"hit_rate_limit":
{ Args: { "p_key": string,"p_max": number,"p_window_seconds": number }; Returns: number
                           },
"replace_dashboard":
{ Args: { "p_only_if_missing"?: boolean,"p_preset": string,"p_widgets": Json }; Returns: string
                           },
"touch_saved_foods":
{ Args: { "p_ids": (string)[] }; Returns: undefined
                           },
"update_saved_food":
{ Args: { "p_food": Json,"p_id": string,"p_ingredients": Json }; Returns: undefined
                           }
          }
          Enums: {
            "inference_purpose": "vision"|"summary"|"question"|"correction"|"label"|"assistant"|"lookup","meal_source": "photo"|"text"|"label"|"saved_food"|"shortcut"|"mcp"|"manual","meal_status": "processing"|"saved"|"failed","nutrient_source": "user"|"label"|"database"|"ai"|"unknown","review_status": "unreviewed"|"reviewed","saved_food_kind": "food"|"recipe"|"meal"|"restaurant"|"supplement","summary_mode": "deterministic"|"local"|"cloud"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "inference_purpose": ["vision", "summary", "question", "correction", "label", "assistant", "lookup"],"meal_source": ["photo", "text", "label", "saved_food", "shortcut", "mcp", "manual"],"meal_status": ["processing", "saved", "failed"],"nutrient_source": ["user", "label", "database", "ai", "unknown"],"review_status": ["unreviewed", "reviewed"],"saved_food_kind": ["food", "recipe", "meal", "restaurant", "supplement"],"summary_mode": ["deterministic", "local", "cloud"]
          }
        }
} as const
