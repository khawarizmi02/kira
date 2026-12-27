// Jest runs the pure `core` domain suite — the spec's primary test target —
// plus the pure receipt reader behind the OCR adapter, the encrypted store with
// its native modules faked, and the helpers behind the build scripts. None loads
// React Native, so no native preset is needed.

/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src/core', '<rootDir>/src/ocr', '<rootDir>/src/store', '<rootDir>/scripts'],
  testMatch: ['**/*.test.ts'],
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: 'tsconfig.jest.json' }],
  },
  moduleFileExtensions: ['ts', 'tsx', 'js', 'json'],
};
