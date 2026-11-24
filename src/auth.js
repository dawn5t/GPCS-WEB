import axios from 'axios';
import { ref } from 'vue';
import authorizationConfig from './auth.config.js';
import routerConfig from './router.config.js';

export const catalogDataContext = ref(null);

function isReadOnlyPartSelection(request) {
    return request.url === '/api/export/part-selection/prepare' &&
        (!request.baseURL || new URL(request.baseURL, window.location.href).origin === window.location.origin);
}

export const contextManager = {
    install(Vue) {
        const contextID = catalogDataContext;

        Vue.$context = {
            getContext() {
                return contextID.value;
            },
            updateContext() {
                const urlParams = new URLSearchParams(window.location.search);
                contextID.value = urlParams.get('context');
            },
            redirectToLogin() {
                window.parent.location.href = routerConfig.endpoints.login;
            },
            requiresLogin(action) {
                if (action == 'upload')
                {
                    return (!authorizationConfig.postData.requireContext || 
                            this.contextID);
                }
                return false;
            },
            setupInterceptors() {
                axios.interceptors.request.use(
                    (request) => {
                        const requestMethod = request.method.toUpperCase();
                        if (contextID.value)
                            request.headers.set('Authorization', 'Context ' + contextID.value);
                        else if (requestMethod == 'POST' && !isReadOnlyPartSelection(request) &&
                                 authorizationConfig.postData.requireContext)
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
                Vue.config.globalProperties.$requiresLogin = this.requiresLogin;
                Vue.config.globalProperties.$redirectToLogin = this.redirectToLogin;
                this.updateContext();
                this.setupInterceptors();
            }
        };
    }
};
