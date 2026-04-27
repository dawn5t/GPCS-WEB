const defaultLoginEndpoint = 'http://127.0.0.1/user/login';

const routerConfig = {
  endpoints: {
    login: import.meta.env.VITE_LOGIN_URL || defaultLoginEndpoint
  },
};

export default routerConfig;
