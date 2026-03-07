<script>
import VChart from 'vue-echarts';
import { use as echartsUse } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { TreeChart } from 'echarts/charts';

echartsUse([CanvasRenderer, TreeChart]);

export default {
    components: {
        VChart
    },
    props: {
        root: {
            type: Object,
            required: true
        }
    },
    data() {
        return {
            chartOption: {
                series: {
                    type: 'tree', 
                    orient: 'horizontal',
                    top: '30px',
                    edgeShape: 'polyline',
                    initialTreeDepth: 3,
                    label: {
                        position: 'top', 
                        align: 'center',
                        fontSize: 12
                    },
                    symbolSize: 16,
                    data: []
                }
            },
            containerHeight: 300
        };
    },
    methods: {
        loadChartData(unit) {
            const specificUnitTypes = [
                'replication', 'transcription', 'translation'
            ];
            let unitName = unit.name;
            if (specificUnitTypes.includes(unit.type))
                unitName = unit.type[0].toUpperCase() + unit.type.slice(1); 
            
            let children = [];
            if (unit.subunits) {
                for (let i = 0; i < unit.subunits.length; i++)
                    children.push(this.loadChartData(unit.subunits[i]));
            }
            
            return { name: unitName, children };
        },
        initChart() {
            this.chartOption.series.data = [this.loadChartData(this.root)];
            this.resizeTree();
        },
        countLeaf(node) {
            if (!node.children || node.children.length === 0) {
                return 1;
            }
            let count = 0;
            for (const child of node.children) {
                count += this.countLeaf(child);
            }
            return count;
        },
        resizeTree() {
            const tree = this.chartOption.series.data[0];
            this.containerHeight = this.countLeaf(tree) * 50;
        }
    },
    created() {
        this.initChart();
    }
};
</script>

<template>
    <div class="chart-container" :style="{ height: containerHeight + 'px' }">
        <v-chart class="chart" :option="chartOption" autoresize />
    </div>
</template>
