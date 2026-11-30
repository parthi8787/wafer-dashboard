/** @type {import('next').NextConfig} */
const nextConfig = {
  // Portable Windows zip: node server.js with no full monorepo needed
  output: 'standalone',
  serverExternalPackages: ['mssql'],
}

export default nextConfig
