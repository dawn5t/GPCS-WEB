import axios from 'axios';

const hasID = value => value !== '' && value !== null && value !== undefined;
export const calibrationPage = {
    props: { partID: [Number, String] },
    data() {
        return {
            name: '', author: '', currentPartID: '', referencePartID: '', experiments: [],
            experimentMeasures: {}, measureSelected: {}, measureRequests: {}, measureErrors: {},
            partProperties: [], propertySelected: {}, customizingProperty: false, customizedPropertyName: '',
            propertiesLoading: false, propertiesError: false, propertyRequest: 0, requestSequence: 0,
            disposed: false, isSubmitting: false, saveRequest: 0, status: '', statusKind: 'info', errors: [],
        };
    },
    computed: {
        experimentIDs() { return this.experiments.map(item => item.ID); },
        sourceMeasures() { return [...new Set(Object.values(this.experimentMeasures).flat())]; },
        measuresLoading() { return Object.keys(this.measureRequests).length > 0; },
        copy() {
            return this.$i18n.locale === 'zh' ? {
                boundary: '请先核对目标元件、来源记录和属性。点击“开始校准”将计算并保存结果；当前页面不提供只计算、不保存的预览。',
                loading: '正在读取选项…', retry: '重试', correct: '请先处理以下问题', required: '请填写此项。',
                target: '请选择目标元件。', experiments: '请至少选择一个来源实验。', measures: '请至少选择一项来源测量。',
                property: '请选择目标属性，或填写自定义属性。', failed: '选项读取失败，请重试。', pending: '请等待读取完成。',
                custom: '自定义属性名称', saving: '正在校准并保存…',
            } : {
                boundary: 'Review the target part, source records and property. Start calibration calculates and saves the result. A calculation-only preview is not available here.',
                loading: 'Loading options…', retry: 'Retry', correct: 'Check the following fields', required: 'Complete this field.',
                target: 'Select a target part.', experiments: 'Select at least one source experiment.', measures: 'Select at least one source measure.',
                property: 'Select a target property or enter a custom name.', failed: 'Unable to load options. Please retry.', pending: 'Wait for options to finish loading.',
                custom: 'Custom property name', saving: 'Calculating and saving…',
            };
        },
    },
    methods: {
        setStatus(message = '', kind = 'info') { this.status = message; this.statusKind = kind; },
        fieldError(id) { return this.errors.find(error => error.id === id)?.message; },
        focusField(id) {
            const element = this.$el.querySelector('#' + id);
            const target = element?.offsetParent ? element : this.$el.querySelector('#' + id + '-mask');
            target?.focus(); target?.scrollIntoView({ block: 'center' });
        },
        async fetchExperimentMeasures(ID) {
            const key = String(ID), request = ++this.requestSequence;
            this.measureRequests[key] = request; delete this.measureErrors[key];
            try {
                const response = await axios.get('/api/experiment/viewMeasures/' + encodeURIComponent(ID));
                if (this.disposed || this.measureRequests[key] !== request) return;
                if (!Array.isArray(response.data.names)) throw new Error('Invalid measure options');
                this.experimentMeasures[key] = response.data.names;
            } catch {
                if (!this.disposed && this.measureRequests[key] === request) this.measureErrors[key] = true;
            } finally {
                if (this.measureRequests[key] === request) delete this.measureRequests[key];
            }
        },
        async fetchPartProperties(ID) {
            const request = ++this.propertyRequest;
            this.partProperties = []; this.propertySelected = {}; this.customizingProperty = false; this.propertiesError = false;
            this.propertiesLoading = hasID(ID);
            if (!hasID(ID)) return;
            try {
                const response = await axios.get('/api/part/viewProperties/' + encodeURIComponent(ID));
                if (this.disposed || request !== this.propertyRequest) return;
                if (!Array.isArray(response.data.names)) throw new Error('Invalid property options');
                this.partProperties = response.data.names;
            } catch {
                if (!this.disposed && request === this.propertyRequest) this.propertiesError = true;
            } finally {
                if (request === this.propertyRequest) this.propertiesLoading = false;
            }
        },
        onPartSelected(part) { this.currentPartID = part.ID; },
        onReferencePartSelected(part) { this.referencePartID = part.ID; },
        onPropertySelectionChanged(event, name) { this.propertySelected = event.target.checked ? { [name]: true } : {}; this.customizingProperty = false; },
        onExperimentSelected(experiment) {
            if (this.experiments.some(item => String(item.ID) === String(experiment.ID))) return;
            this.experiments.push({ ID: experiment.ID, name: experiment.name });
            this.fetchExperimentMeasures(experiment.ID);
        },
        removeExperiment(ID) {
            this.experiments = this.experiments.filter(item => String(item.ID) !== String(ID));
            delete this.measureRequests[String(ID)]; delete this.measureErrors[String(ID)]; delete this.experimentMeasures[String(ID)];
            for (const name of Object.keys(this.measureSelected)) if (!this.sourceMeasures.includes(name)) delete this.measureSelected[name];
        },
        async submit() {
            if (this.isSubmitting || this.disposed) return;
            const errors = [], add = (id, message) => errors.push({ id, message });
            if (!this.name.trim()) add('name', this.$t('calibration.Name') + ': ' + this.copy.required);
            if (!this.author.trim()) add('author', this.$t('calibration.Author') + ': ' + this.copy.required);
            if (!hasID(this.currentPartID)) add('partID', this.copy.target);
            if (!this.experiments.length) add('experimentID', this.copy.experiments);
            const measureNames = this.sourceMeasures.filter(name => this.measureSelected[name]);
            if (!measureNames.length) add(this.experiments.length ? 'calibration-measures' : 'experimentID', this.copy.measures);
            if (this.measuresLoading || this.propertiesLoading) add('calibration-options', this.copy.pending);
            if (this.propertiesError || Object.keys(this.measureErrors).length) add('calibration-options', this.copy.failed);
            const propertyName = this.customizingProperty ? this.customizedPropertyName.trim() : this.partProperties.find(name => this.propertySelected[name]);
            if (!propertyName) add(hasID(this.currentPartID) ? 'calibration-property' : 'partID', this.copy.property);
            this.errors = errors;
            if (errors.length) { await this.$nextTick(); this.$el.querySelector('.calibration-errors')?.focus(); return; }
            const data = { name: this.name.trim(), author: this.author.trim(), partID: this.currentPartID,
                referencePartID: hasID(this.referencePartID) ? this.referencePartID : null,
                experimentIDs: [...this.experimentIDs], measureNames, propertyName };
            const request = ++this.saveRequest;
            this.setStatus(''); this.isSubmitting = true;
            try {
                const response = await axios.post('/api/calibration/calibrate', data);
                if (this.disposed || request !== this.saveRequest) return;
                if (typeof response.data?.message !== 'string') throw new Error('Invalid calibration response');
                if (response.data.message) this.setStatus(this.$t('calibration.Error: _message_', { message: response.data.message }), 'error');
                else this.setStatus(this.$t('calibration.Part calibrated successfully'), 'success');
            } catch {
                if (!this.disposed && request === this.saveRequest) this.setStatus(this.$t('calibration.Failed to launch calibration'), 'error');
            } finally { if (!this.disposed && request === this.saveRequest) this.isSubmitting = false; }
        },
    },
    mounted() { if (hasID(this.partID)) this.currentPartID = this.partID; },
    beforeUnmount() { this.disposed = true; this.propertyRequest++; this.measureRequests = {}; },
    watch: {
        currentPartID(ID) { if (!this.name && hasID(ID)) this.name = 'Calibration for part ' + ID; this.fetchPartProperties(ID); },
        partID(ID) { this.saveRequest++; this.isSubmitting = false; this.setStatus(''); this.errors = []; this.currentPartID = ID ?? ''; },
    },
};
