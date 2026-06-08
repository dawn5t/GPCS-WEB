<script>
import VChart from 'vue-echarts';
import { use as echartsUse } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { TreeChart } from 'echarts/charts';
import ReferenceList from './ReferenceList.vue';
import '../assets/UnitTree.css'

echartsUse([CanvasRenderer, TreeChart]);

export default {
    components: {
        VChart,
        ReferenceList
    },
    props: {
        root: {
            type: Object,
            required: true
        }, 
        referenceUrlPrefix: String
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
            containerHeight: 250,
            minContainerHeight: 250,
            hoveredNode: null,
            hoveredPosition: { x: 0, y: 0 },
            unitTypeNameMap: {
                'replication': this.$t('unitTree.unitTypes.Replication Unit'),
                'transcription': this.$t('unitTree.unitTypes.Transcription Unit'),
                'translation': this.$t('unitTree.unitTypes.Translation Unit')
            }
        };
    },
    methods: {
        loadChartData(unit) {
            let unitName = this.unitTypeNameMap[unit.type] || unit.name;
            
            let children = [];
            if (unit.subunits) {
                for (let i = 0; i < unit.subunits.length; i++)
                    children.push(this.loadChartData(unit.subunits[i]));
            }
            
            let references = null;
            if (unit.references)
                references = unit.references;

            return { name: unitName, children, references: references};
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
            this.containerHeight = Math.max(this.countLeaf(tree) * 50, 
                                            this.minContainerHeight);
        },
        onTreeHovered(params) {
            const data = params.data;
            if (data.references && data.references.length > 0) {
                this.hoveredNode = data;
                const position = params.event;
                this.hoveredPosition = {
                    x: position.offsetX,
                    y: position.offsetY
                };
            } else {
                this.hoveredNode = null;
            }
        }
    },
    created() {
        this.initChart();
    }
};
</script>

<template>
<div class="chart-container" :style="{ height: containerHeight + 'px' }">
    <v-chart class="chart" :option="chartOption" autoresize 
        @mouseover="onTreeHovered"/>
    <div v-if="hoveredNode" class="chart-popover" 
        :style="{ left: hoveredPosition.x+'px', top: hoveredPosition.y+'px' }"
        @mouseleave="hoveredNode = null">
        <div>
            <div class="chart-popover-title">
                {{ $t('unitTree.References') }}
            </div>
            <ReferenceList :references="hoveredNode.references" />
        </div>
    </div>
</div>
</template>
