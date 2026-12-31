/** Stable save/protocol identifiers. Renames require a migration. */
export const CONTENT_VERSION = 1;
export const BUILDING_KINDS = [
  'factory',
  'power',
  'warehouse',
  'residential',
  'skyscraper',
  'shop',
] as const;
export type BuildingKind = (typeof BUILDING_KINDS)[number];
// The original all-or-nothing module already represents four panels.
export const SOLAR_LEVELS = [
  'solar-roof-1',
  'solar-roof-2',
  'solar-roof-3',
  'solar-roof',
] as const;
export const MODULE_KINDS = [
  'turbine',
  'heat-exchanger',
  'furnace',
  'scrubber',
  'loading-bay',
  ...SOLAR_LEVELS,
] as const;
export type BuildingModule = (typeof MODULE_KINDS)[number];
export const PROJECT_IDS = [
  'freight-coordination',
  'materials-exchange',
] as const;
export type ProjectId = (typeof PROJECT_IDS)[number];
export const TECHNOLOGY_IDS = [
  'shared-procurement',
  'coordinated-logistics',
] as const;
export type TechnologyId = (typeof TECHNOLOGY_IDS)[number];
