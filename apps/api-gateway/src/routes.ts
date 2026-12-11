const ACCOUNTS_SERVICE_PORT = process.env.ACCOUNTS_SERVICE_PORT ?? '3001';
const API_GATEWAY_SERVICE_PORT = process.env.API_GATEWAY_SERVICE_PORT ?? '3009';
export const RECORDS_SERVICE_PORT = process.env.RECORDS_SERVICE_PORT ?? '3002';
const CREDITS_SERVICE_PORT = process.env.CREDITS_SERVICE_PORT ?? '3003';
const CAPTURE_SERVICE_PORT = process.env.CAPTURE_SERVICE_PORT ?? '3005';
export const FRONTEND_URL = process.env.FRONTEND_URL ?? 'http://localhost:3000';
export const NEXT_PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3009';

export const routes = {
  accounts: {
    $: 'accounts',
    destinyPort: ACCOUNTS_SERVICE_PORT,
    gatewayPort: API_GATEWAY_SERVICE_PORT,
    destiny: `http://localhost:${ACCOUNTS_SERVICE_PORT}/accounts`,
    gateway: `http://localhost:${API_GATEWAY_SERVICE_PORT}/accounts`,
  },
  auth: {
    $: 'auth',
    login: {
      $: 'login',
      destinyPort: ACCOUNTS_SERVICE_PORT,
      gatewayPort: API_GATEWAY_SERVICE_PORT,
      destiny: `http://localhost:${ACCOUNTS_SERVICE_PORT}/auth/login`,
      gateway: `http://localhost:${API_GATEWAY_SERVICE_PORT}/auth/login`,
    },
    forgotPassword: {
      $: 'forgot-password',
      destinyPort: ACCOUNTS_SERVICE_PORT,
      gatewayPort: API_GATEWAY_SERVICE_PORT,
      destiny: `http://localhost:${ACCOUNTS_SERVICE_PORT}/auth/forgot-password`,
      gateway: `http://localhost:${API_GATEWAY_SERVICE_PORT}/auth/forgot-password`,
    },
    resetPassword: {
      $: 'reset-password',
      destinyPort: ACCOUNTS_SERVICE_PORT,
      gatewayPort: API_GATEWAY_SERVICE_PORT,
      destiny: `http://localhost:${ACCOUNTS_SERVICE_PORT}/auth/reset-password`,
      gateway: `http://localhost:${API_GATEWAY_SERVICE_PORT}/auth/reset-password`,
    },
    logout: {
      $: 'logout',
      gateway: `http://localhost:${API_GATEWAY_SERVICE_PORT}/auth/login`,
    },
  },
  records: {
    $: 'records',
    destinyPort: RECORDS_SERVICE_PORT,
    gatewayPort: API_GATEWAY_SERVICE_PORT,
    destiny: `http://localhost:${RECORDS_SERVICE_PORT}/records`,
    gateway: `http://localhost:${API_GATEWAY_SERVICE_PORT}/records`,
  },
  credits: {
    $: 'credits',
    destinyPort: CREDITS_SERVICE_PORT,
    gatewayPort: API_GATEWAY_SERVICE_PORT,
    destiny: `http://localhost:${CREDITS_SERVICE_PORT}/credits`,
    gateway: `http://localhost:${API_GATEWAY_SERVICE_PORT}/credits`,
  },
  captures: {
    $: 'captures',
    destinyPort: CAPTURE_SERVICE_PORT,
    gatewayPort: API_GATEWAY_SERVICE_PORT,
    destiny: `http://localhost:${CAPTURE_SERVICE_PORT}/captures`,
    gateway: `http://localhost:${API_GATEWAY_SERVICE_PORT}/captures`,
  },
} as const;

// api-gateway-host
// api-gateway-port
//

//
// routes[host][controller][path]
// const rt = {
//   gateway: {
//     port: 3002,
//     host: 'http://localhost',
//     auth: {
//       $: 'auth',
//       login: '/auth/login'
//     }
//   },
//   accounts: {
//
//   }
// }
