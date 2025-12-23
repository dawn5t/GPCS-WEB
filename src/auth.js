import axios from 'axios';
import routerConfig from './router.config.js';


export const contextManager = {
    install(Vue) {
        Vue.$context = {
            contextID: null,

            getContext(){
                const urlParams = new URLSearchParams(window.location.search);
                this.contextID = urlParams.get('context');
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
                            window.parent.location.href = routerConfig.endpoints.login;
                        return Promise.reject(error);
                    }
                );
            },
            initialize(instance) {
                this.getContext();
                this.setupInterceptors();
            }
        };
    }
};
