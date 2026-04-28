const defaultLoginEndpoint = '/user/login';

const routerConfig = {
  endpoints: {
    login: import.meta.env.VITE_LOGIN_URL || defaultLoginEndpoint
  },
};

export default routerConfig;
