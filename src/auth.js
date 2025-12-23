import axios from 'axios';
import routerConfig from './router.config.js';


export const contextManager = {
    install(Vue) {
        Vue.$context = {
            contextID: null,

            getContext() {
                return this.contextID;
            },
            updateContext() {
                const urlParams = new URLSearchParams(window.location.search);
                this.contextID = urlParams.get('context');
            },
            redirectToLogin() {
                window.parent.location.href = routerConfig.endpoints.login;
            },
            setupInterceptors() {
                axios.interceptors.request.use(
                    (request) => {
                        const requestMethod = request.method.toUpperCase();
                        if (this.contextID)
                            request.headers.set('Authorization', 'Context ' + this.contextID);
                        else if (requestMethod == 'POST')
                            return Promise.reject('unauthorized');
                        return request;
                    },
                    (error) => Promise.reject(error)
                );

                axios.interceptors.response.use(
                    (response) => response,
                    (error) => {
                        if (error == 'unauthorized')
                            this.redirectToLogin();
                        return Promise.reject(error);
                    }
                );
            },
            initialize(instance) {
                Vue.config.globalProperties.$getContext = this.getContext;
                Vue.config.globalProperties.$redirectToLogin = this.redirectToLogin;
                this.updateContext();
                this.setupInterceptors();
            }
        };
    }
};
