import { babel } from "@rollup/plugin-babel";
import nodeResolve from "@rollup/plugin-node-resolve";
import { resolve } from "node:path";

const extensions = [".ts", ".js"];

const createConfig = (cliArgs) => {
  const hostConfig = {
    input: resolve("host", "src", "hostmain.ts"),
    output: {
      name: "hostmain",
      file: resolve(
        "dist",
        "debug",
        "org.yellcorp.psd2json",
        "host",
        "hostmain.jsx",
      ),
      format: "iife",
      sourcemap: true,
    },
    plugins: [
      // modulesOnly prevents the inclusion of CommonJS packages from
      // node_modules - the likelihood of any given npm package being usable in
      // ExtendScript is extremely low.
      nodeResolve({ extensions, modulesOnly: true }),

      // Strips types and downlevels to ES3. See babel.config.json.
      babel({ babelHelpers: "bundled", extensions }),
    ],
  };

  return [hostConfig];
};

export default createConfig;
