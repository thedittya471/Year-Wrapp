/** @type {import('next').NextConfig} */
export default {
  output: "export", // static site in apps/web/out, hostable anywhere
  transpilePackages: ["@wrap/contracts"],
};
