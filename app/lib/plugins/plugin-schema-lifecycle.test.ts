/**
 * Lot2: Plugin schema lifecycle tests.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { applyPluginSchema, softDeletePluginSchema, undeletePluginSchema } from './plugin-schema-lifecycle';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PluginManifest } from './workspace-plugin-entitlement';

describe('Plugin Schema Lifecycle (Lot2)', () => {
  let mockSupabase: SupabaseClient;
  const workspaceId = '550e8400-e29b-41d4-a716-446655440000';
  const pluginId = 'demo-cartridge';

  beforeEach(() => {
    vi.clearAllMocks();

    // Mock Supabase client
    mockSupabase = {
      from: vi.fn((table: string) => {
        if (table === 'custom_object_schemas') {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                ilike: vi.fn(() => ({
                  maybeSingle: vi.fn(async () => ({ data: null, error: null })),
                  is: vi.fn(() => ({
                    maybeSingle: vi.fn(async () => ({ data: null, error: null })),
                  })),
                })),
              })),
            })),
            insert: vi.fn(() => ({
              select: vi.fn(() => ({
                single: vi.fn(async () => ({
                  data: { id: 'obj_test123' },
                  error: null,
                })),
              })),
            })),
            update: vi.fn(() => ({
              eq: vi.fn(() => ({
                eq: vi.fn(() => ({
                  is: vi.fn(() => ({
                    select: vi.fn(async () => ({
                      data: [{ id: 'obj1' }, { id: 'obj2' }],
                      error: null,
                    })),
                  })),
                  not: vi.fn(() => ({
                    select: vi.fn(async () => ({
                      data: [{ id: 'obj1' }],
                      error: null,
                    })),
                  })),
                })),
              })),
            })),
          };
        }
        if (table === 'custom_records') {
          return {
            update: vi.fn(() => ({
              eq: vi.fn(() => ({
                eq: vi.fn(() => ({
                  is: vi.fn(() => ({
                    select: vi.fn(async () => ({
                      data: [{ id: 'rec1' }, { id: 'rec2' }, { id: 'rec3' }],
                      error: null,
                    })),
                  })),
                  not: vi.fn(() => ({
                    select: vi.fn(async () => ({
                      data: [{ id: 'rec1' }, { id: 'rec2' }],
                      error: null,
                    })),
                  })),
                })),
              })),
            })),
          };
        }
        return {};
      }),
    } as unknown as SupabaseClient;
  });

  describe('applyPluginSchema', () => {
    it('should apply schema pack with objects and fields', async () => {
      const manifest: PluginManifest = {
        id: pluginId,
        name: 'Demo Cartridge',
        version: '0.1.0',
        description: 'Test plugin',
        schemaPacks: [
          {
            id: 'demo-pack',
            name: 'Demo Pack',
            objects: [
              {
                name: 'Test Object',
                apiName: 'test_object',
                fields: [
                  {
                    name: 'Test Field',
                    apiName: 'test_field',
                    type: 'text_short',
                    required: false,
                  },
                ],
              },
            ],
          },
        ],
      };

      const result = await applyPluginSchema(mockSupabase, workspaceId, pluginId, manifest);

      expect(result.applied).toBe(1);
      expect(result.skipped).toBe(0);
      expect(result.skippedObjects).toEqual([]);
    });

    it('should skip objects with name conflicts', async () => {
      // Mock existing object
      mockSupabase.from = vi.fn((table: string) => {
        if (table === 'custom_object_schemas') {
          return {
            select: vi.fn(() => ({
              eq: vi.fn(() => ({
                ilike: vi.fn(() => ({
                  maybeSingle: vi.fn(async () => ({
                    data: {
                      id: 'existing_obj',
                      api_name: 'contacts',
                      plugin_id: null,
                      deleted_at: null,
                    },
                    error: null,
                  })),
                  is: vi.fn(() => ({
                    maybeSingle: vi.fn(async () => ({
                      data: {
                        id: 'existing_obj',
                        api_name: 'contacts',
                        plugin_id: null,
                        deleted_at: null,
                      },
                      error: null,
                    })),
                  })),
                })),
              })),
            })),
          };
        }
        return {};
      }) as any;

      const manifest: PluginManifest = {
        id: pluginId,
        name: 'Demo Cartridge',
        version: '0.1.0',
        description: 'Test plugin',
        schemaPacks: [
          {
            id: 'demo-pack',
            name: 'Demo Pack',
            objects: [
              {
                name: 'Contacts',
                apiName: 'contacts',
                fields: [],
              },
            ],
          },
        ],
      };

      const result = await applyPluginSchema(mockSupabase, workspaceId, pluginId, manifest);

      expect(result.applied).toBe(0);
      expect(result.skipped).toBe(1);
      expect(result.skippedObjects).toContain('contacts');
    });

    it('should handle empty schema packs', async () => {
      const manifest: PluginManifest = {
        id: pluginId,
        name: 'Demo Cartridge',
        version: '0.1.0',
        description: 'Test plugin',
        schemaPacks: [],
      };

      const result = await applyPluginSchema(mockSupabase, workspaceId, pluginId, manifest);

      expect(result.applied).toBe(0);
      expect(result.skipped).toBe(0);
    });

    it('should handle manifest without schema packs', async () => {
      const manifest: PluginManifest = {
        id: pluginId,
        name: 'Demo Cartridge',
        version: '0.1.0',
        description: 'Test plugin',
      };

      const result = await applyPluginSchema(mockSupabase, workspaceId, pluginId, manifest);

      expect(result.applied).toBe(0);
      expect(result.skipped).toBe(0);
    });
  });

  describe('softDeletePluginSchema', () => {
    it('should soft-delete objects and records owned by plugin', async () => {
      const result = await softDeletePluginSchema(mockSupabase, workspaceId, pluginId);

      expect(result.objectsDeleted).toBe(2);
      expect(result.recordsDeleted).toBe(3);
    });

    it('should handle no objects/records to delete', async () => {
      mockSupabase.from = vi.fn((table: string) => ({
        update: vi.fn(() => ({
          eq: vi.fn(() => ({
            eq: vi.fn(() => ({
              is: vi.fn(() => ({
                select: vi.fn(async () => ({
                  data: [],
                  error: null,
                })),
              })),
            })),
          })),
        })),
      })) as any;

      const result = await softDeletePluginSchema(mockSupabase, workspaceId, pluginId);

      expect(result.objectsDeleted).toBe(0);
      expect(result.recordsDeleted).toBe(0);
    });
  });

  describe('undeletePluginSchema', () => {
    it('should restore soft-deleted objects and records', async () => {
      const result = await undeletePluginSchema(mockSupabase, workspaceId, pluginId);

      expect(result.objectsRestored).toBe(1);
      expect(result.recordsRestored).toBe(2);
    });

    it('should handle no soft-deleted items to restore', async () => {
      mockSupabase.from = vi.fn((table: string) => ({
        update: vi.fn(() => ({
          eq: vi.fn(() => ({
            eq: vi.fn(() => ({
              not: vi.fn(() => ({
                select: vi.fn(async () => ({
                  data: [],
                  error: null,
                })),
              })),
            })),
          })),
        })),
      })) as any;

      const result = await undeletePluginSchema(mockSupabase, workspaceId, pluginId);

      expect(result.objectsRestored).toBe(0);
      expect(result.recordsRestored).toBe(0);
    });
  });
});
