// Overlap types - detecting and managing concurrent modifications

/**
 * Overlap type - what kind of overlap was detected
 */
export type OverlapType =
  | 'same_file'           // Two agents modified the same file
  | 'same_directory'      // Two agents working in the same directory tree
  | 'special_file'        // Modifications to a high-risk file
  | 'dependency_conflict' // Package.json/lock file conflicts
  | 'migration_conflict'  // Multiple migrations being created
  | 'schema_conflict';    // API or database schema conflicts

/**
 * Overlap severity
 */
export type OverlapSeverity = 'info' | 'warning' | 'critical';

/**
 * Overlap between two sessions
 */
export interface Overlap {
  /** Unique ID */
  id: string;
  /** Type of overlap */
  type: OverlapType;
  /** Severity level */
  severity: OverlapSeverity;
  /** Sessions involved */
  sessions: [string, string];
  /** Paths that overlap */
  paths: string[];
  /** When detected */
  detectedAt: string;
  /** Human-readable description */
  description: string;
  /** Whether this has been acknowledged */
  acknowledged: boolean;
  /** Resolution if any */
  resolution?: OverlapResolution;
}

/**
 * How an overlap was resolved
 */
export interface OverlapResolution {
  type: 'merged_first' | 'split' | 'deferred' | 'dismissed' | 'assigned_owner';
  /** Session that took ownership, if applicable */
  owner?: string;
  /** Timestamp of resolution */
  resolvedAt: string;
  /** Notes */
  notes?: string;
}

/**
 * Special file - files that need extra attention
 */
export interface SpecialFile {
  /** Glob pattern to match */
  pattern: string;
  /** Why this is special */
  reason: string;
  /** Default severity when touched */
  severity: OverlapSeverity;
  /** Category for grouping */
  category: 'lockfile' | 'migration' | 'config' | 'schema' | 'ci' | 'auth' | 'custom';
}

/**
 * Default special files - common high-risk files
 */
export const DEFAULT_SPECIAL_FILES: SpecialFile[] = [
  // Lock files
  { pattern: 'package-lock.json', reason: 'NPM lock file - concurrent modifications cause conflicts', severity: 'critical', category: 'lockfile' },
  { pattern: 'yarn.lock', reason: 'Yarn lock file - concurrent modifications cause conflicts', severity: 'critical', category: 'lockfile' },
  { pattern: 'pnpm-lock.yaml', reason: 'PNPM lock file - concurrent modifications cause conflicts', severity: 'critical', category: 'lockfile' },
  { pattern: 'Cargo.lock', reason: 'Cargo lock file - concurrent modifications cause conflicts', severity: 'critical', category: 'lockfile' },
  { pattern: 'Gemfile.lock', reason: 'Bundler lock file - concurrent modifications cause conflicts', severity: 'critical', category: 'lockfile' },
  { pattern: 'poetry.lock', reason: 'Poetry lock file - concurrent modifications cause conflicts', severity: 'critical', category: 'lockfile' },
  { pattern: 'composer.lock', reason: 'Composer lock file - concurrent modifications cause conflicts', severity: 'critical', category: 'lockfile' },
  
  // Migrations
  { pattern: '**/migrations/**', reason: 'Database migrations - ordering matters', severity: 'critical', category: 'migration' },
  { pattern: '**/migrate/**', reason: 'Database migrations - ordering matters', severity: 'critical', category: 'migration' },
  
  // Build/config
  { pattern: 'package.json', reason: 'Package manifest - version and dependency conflicts', severity: 'warning', category: 'config' },
  { pattern: 'tsconfig.json', reason: 'TypeScript config - affects all compilation', severity: 'warning', category: 'config' },
  { pattern: 'vite.config.*', reason: 'Vite config - affects build', severity: 'warning', category: 'config' },
  { pattern: 'webpack.config.*', reason: 'Webpack config - affects build', severity: 'warning', category: 'config' },
  { pattern: '.env*', reason: 'Environment config - sensitive settings', severity: 'warning', category: 'config' },
  
  // CI/CD
  { pattern: '.github/workflows/**', reason: 'GitHub Actions - affects CI/CD', severity: 'warning', category: 'ci' },
  { pattern: '.gitlab-ci.yml', reason: 'GitLab CI - affects CI/CD', severity: 'warning', category: 'ci' },
  { pattern: 'Dockerfile*', reason: 'Docker config - affects deployment', severity: 'warning', category: 'ci' },
  { pattern: 'docker-compose*.yml', reason: 'Docker Compose - affects deployment', severity: 'warning', category: 'ci' },
  
  // Schema files
  { pattern: '**/schema.prisma', reason: 'Prisma schema - database model changes', severity: 'critical', category: 'schema' },
  { pattern: '**/*.graphql', reason: 'GraphQL schema - API contract', severity: 'warning', category: 'schema' },
  { pattern: '**/openapi.yaml', reason: 'OpenAPI spec - API contract', severity: 'warning', category: 'schema' },
  { pattern: '**/swagger.yaml', reason: 'Swagger spec - API contract', severity: 'warning', category: 'schema' },
  
  // Auth
  { pattern: '**/auth/**', reason: 'Authentication code - security sensitive', severity: 'warning', category: 'auth' },
  { pattern: '**/middleware/auth*', reason: 'Auth middleware - security sensitive', severity: 'warning', category: 'auth' },
];

/**
 * Overlap detection config
 */
export interface OverlapConfig {
  /** Custom special files to watch */
  specialFiles: SpecialFile[];
  /** Whether to include default special files */
  includeDefaults: boolean;
  /** Minimum overlap severity to notify about */
  notifySeverity: OverlapSeverity;
  /** Directories to ignore for overlap detection */
  ignorePaths: string[];
}
