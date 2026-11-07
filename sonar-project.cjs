
// const fs = require("node:fs");
// const path = require("node:path");
// const scanner = require("sonarqube-scanner");

// const PROJECT_ROOT = __dirname;
// const ALLOWED_ENV_FILES = new Set([".env"]);
// const SAFE_ENV_KEY = /^[A-Z0-9_]+$/;
// const SAFE_CONFIG_KEY = /^[A-Za-z0-9._-]+$/;
// const SAFE_RELATIVE_PATH = /^[A-Za-z0-9./_-]+$/;

// const sanitizeSecret = (value) => {
//   if (typeof value !== "string") return "";
//   const trimmed = value.trim();
//   if (!trimmed || /[\r\n]/.test(trimmed)) {
//     return "";
//   }
//   return trimmed;
// };

// const isProjectRelativePath = (candidate) => {
//   if (typeof candidate !== "string" || !SAFE_RELATIVE_PATH.test(candidate)) {
//     return false;
//   }

//   const resolvedPath = path.resolve(PROJECT_ROOT, candidate);
//   const relativePath = path.relative(PROJECT_ROOT, resolvedPath);
//   return relativePath !== "" && !relativePath.startsWith("..");
// };

// const loadEnvFile = (fileName) => {
//   if (!ALLOWED_ENV_FILES.has(fileName)) {
//     return;
//   }

//   const envPath = path.join(PROJECT_ROOT, fileName);
//   if (!fs.existsSync(envPath)) {
//     return;
//   }

//   const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
//   for (const line of lines) {
//     const trimmed = line.trim();
//     if (!trimmed || trimmed.startsWith("#")) continue;

//     const eqIndex = trimmed.indexOf("=");
//     if (eqIndex === -1) continue;

//     const key = trimmed.slice(0, eqIndex).trim();
//     let value = trimmed.slice(eqIndex + 1).trim();

//     if (!SAFE_ENV_KEY.test(key)) continue;

//     if (
//       (value.startsWith('"') && value.endsWith('"')) ||
//       (value.startsWith("'") && value.endsWith("'"))
//     ) {
//       value = value.slice(1, -1);
//     }

//     if (process.env[key] === undefined) {
//       process.env[key] = value;
//     }
//   }
// };

// const pkg = require("./package.json");
// const readEnv = (key, altKey) => {
//   if (!SAFE_CONFIG_KEY.test(key)) return undefined;
//   if (process.env[key] !== undefined) return process.env[key];
//   if (altKey && SAFE_CONFIG_KEY.test(altKey)) {
//     return process.env[altKey];
//   }
//   return undefined;
// };

// const resolveReportPath = (input, fallback) => {
//   const candidate =
//     typeof input === "string" && input.trim() ? input.trim() : fallback;
//   if (!isProjectRelativePath(candidate)) {
//     return fallback;
//   }

//   const absolutePath = path.resolve(PROJECT_ROOT, candidate);
//   return fs.existsSync(absolutePath) ? candidate : fallback;
// };

// loadEnvFile(".env");

// const projectKey =
//   readEnv("SONAR_PROJECT_KEY", "sonar.projectKey") || pkg.name || "react19";
// const projectName =
//   readEnv("SONAR_PROJECT_NAME", "sonar.projectName") || pkg.name || "react19";
// const projectVersion =
//   readEnv("SONAR_PROJECT_VERSION", "sonar.projectVersion") ||
//   pkg.version ||
//   "0.0.0";
// const serverUrl = sanitizeSecret(
//   readEnv("SONAR_HOST_URL", "sonar.host.url"),
// );
// const tsconfigPath = resolveReportPath(
//   readEnv("SONAR_TSCONFIG_PATH", "sonar.typescript.tsconfigPath") ||
//     readEnv("SONAR_TSCONFIG_PATHS", "sonar.typescript.tsconfigPaths"),
//   "tsconfig.sonar.json",
// );
// const lcovPath = resolveReportPath(
//   readEnv(
//     "SONAR_LCOV_REPORT_PATHS",
//     "sonar.javascript.lcov.reportPaths",
//   ),
//   "coverage/lcov.info",
// );
// const testExecutionReportPath = resolveReportPath(
//   readEnv(
//     "SONAR_TEST_EXECUTION_REPORT_PATHS",
//     "sonar.testExecutionReportPaths",
//   ),
//   "coverage/sonar-report.xml",
// );
// const sonarToken = sanitizeSecret(readEnv("SONAR_TOKEN", "sonar.token"));
// const sonarLogin = sanitizeSecret(readEnv("SONAR_LOGIN", "sonar.login"));

// if (!serverUrl || (!sonarToken && !sonarLogin)) {
//   console.error("SonarQube configuration is incomplete.");
//   process.exit(1);
// }

// const options = {
//   "sonar.projectKey": projectKey,
//   "sonar.projectName": projectName,
//   "sonar.projectVersion": projectVersion,
//   "sonar.typescript.tsconfigPath": tsconfigPath,
//   "sonar.typescript.tsconfigPaths": tsconfigPath,
//   "sonar.organization": readEnv("SONAR_ORGANIZATION", "sonar.organization"),
//   "sonar.sourceEncoding":
//     readEnv("SONAR_SOURCE_ENCODING", "sonar.sourceEncoding") || "UTF-8",
//   "sonar.sources": readEnv("SONAR_SOURCES", "sonar.sources") || "src",
//   "sonar.tests": readEnv("SONAR_TESTS", "sonar.tests") || "src/test",
//   "sonar.test.inclusions":
//     readEnv("SONAR_TEST_INCLUSIONS", "sonar.test.inclusions") ||
//     "**/*.test.ts,**/*.test.tsx,**/*.spec.ts,**/*.spec.tsx",
//   "sonar.javascript.lcov.reportPaths": lcovPath,
//   "sonar.testExecutionReportPaths": testExecutionReportPath,
//   "sonar.exclusions":
//     readEnv("SONAR_EXCLUSIONS", "sonar.exclusions") ||
//     "**/node_modules/**,**/dist/**,**/build/**,**/coverage/**,**/*.config.*",
//   "sonar.coverage.exclusions":
//     readEnv("SONAR_COVERAGE_EXCLUSIONS", "sonar.coverage.exclusions") ||
//     "**/*.test.*,**/*.spec.*,src/test/**,src/main.tsx",
//   "sonar.language": readEnv("SONAR_LANGUAGE", "sonar.language") || "ts",
// };

// if (sonarToken) {
//   options["sonar.token"] = sonarToken;
// } else if (sonarLogin) {
//   options["sonar.login"] = sonarLogin;
// }

// scanner.scan(
//   {
//     serverUrl,
//     options,
//   },
//   (error) => {
//     if (error) {
//       console.error("SonarQube scan failed.");
//       process.exit(1);
//     }
//     process.exit(0);
//   },
// );
