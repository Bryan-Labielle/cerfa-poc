<script setup lang="ts">
import { ref, onMounted, computed, watch } from 'vue';
import { router } from '@inertiajs/vue3';
import DeclarationLayout from '@/layouts/declaration/DeclarationLayout.vue';
import { StepHeader, DocumentPreview } from '@/components/declaration';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useProjectState } from '@/composables/useProjectState';
import { useDocumentGeneration } from '@/composables/useDocumentGeneration';
import declarationRoutes from '@/routes/declaration';

const { declaration, loadFromStorage, saveProject } = useProjectState();
const { getDocument, generateDocument, downloadAsPNG, downloadAsSVG } = useDocumentGeneration();

// Material options
const FACADE_MATERIALS = [
    { id: 'crepi', label: 'Crepi', color: '#f5f5f4' },
    { id: 'brique', label: 'Brique', color: '#b45309' },
    { id: 'pierre', label: 'Pierre', color: '#d6d3d1' },
    { id: 'bardage-bois', label: 'Bardage bois', color: '#92400e' },
    { id: 'bardage-metal', label: 'Bardage metal', color: '#6b7280' },
    { id: 'parpaing', label: 'Parpaing', color: '#9ca3af' },
];

const ROOF_MATERIALS = [
    { id: 'tuiles', label: 'Tuiles terre cuite', color: '#dc2626' },
    { id: 'ardoise', label: 'Ardoise', color: '#374151' },
    { id: 'bac-acier', label: 'Bac acier', color: '#6b7280' },
    { id: 'zinc', label: 'Zinc', color: '#a1a1aa' },
    { id: 'toit-vegetal', label: 'Toit vegetalise', color: '#16a34a' },
    { id: 'shingle', label: 'Shingle', color: '#44403c' },
];

const WINDOW_MATERIALS = [
    { id: 'pvc-blanc', label: 'PVC blanc', color: '#ffffff' },
    { id: 'pvc-gris', label: 'PVC gris', color: '#6b7280' },
    { id: 'alu-gris', label: 'Aluminium gris', color: '#71717a' },
    { id: 'alu-noir', label: 'Aluminium noir', color: '#18181b' },
    { id: 'bois', label: 'Bois', color: '#92400e' },
];

// RAL Colors for custom selection
const RAL_COLORS = [
    { code: 'RAL 9010', name: 'Blanc pur', hex: '#ffffff' },
    { code: 'RAL 9016', name: 'Blanc trafic', hex: '#f7f5f0' },
    { code: 'RAL 1013', name: 'Blanc perle', hex: '#eae6ca' },
    { code: 'RAL 7035', name: 'Gris clair', hex: '#d5d5d0' },
    { code: 'RAL 7016', name: 'Gris anthracite', hex: '#383e42' },
    { code: 'RAL 7021', name: 'Gris noir', hex: '#2e3234' },
    { code: 'RAL 3000', name: 'Rouge feu', hex: '#af2b1e' },
    { code: 'RAL 8017', name: 'Brun chocolat', hex: '#45322e' },
    { code: 'RAL 6005', name: 'Vert mousse', hex: '#0e4243' },
    { code: 'RAL 5010', name: 'Bleu gentiane', hex: '#0e4f87' },
];

// Form state
const selectedFacadeMaterial = ref('crepi');
const selectedRoofMaterial = ref('tuiles');
const selectedWindowMaterial = ref('pvc-blanc');
const facadeColor = ref('#f5f5f4');
const roofColor = ref('#dc2626');
const showColorPicker = ref<'facade' | 'roof' | null>(null);

// Computed
const hasProject = computed(() => !!declaration.value.project);
const dpc4Document = computed(() => getDocument('dpc4'));
const canContinue = computed(() => hasProject.value);

const projectSummary = computed(() => {
    if (!declaration.value.project) return null;
    return {
        name: declaration.value.project.name,
        width: declaration.value.project.width,
        length: declaration.value.project.length,
        height: declaration.value.project.height,
    };
});

const currentMaterials = computed(() => ({
    facade: FACADE_MATERIALS.find(m => m.id === selectedFacadeMaterial.value)?.label || 'Crepi',
    roof: ROOF_MATERIALS.find(m => m.id === selectedRoofMaterial.value)?.label || 'Tuiles',
    windows: WINDOW_MATERIALS.find(m => m.id === selectedWindowMaterial.value)?.label || 'PVC blanc',
}));

// Update material color when selection changes
watch(selectedFacadeMaterial, (newVal) => {
    const material = FACADE_MATERIALS.find(m => m.id === newVal);
    if (material) facadeColor.value = material.color;
});

watch(selectedRoofMaterial, (newVal) => {
    const material = ROOF_MATERIALS.find(m => m.id === newVal);
    if (material) roofColor.value = material.color;
});

// Generate preview
async function generatePreview() {
    if (!declaration.value.project) return;

    // Update project materials
    declaration.value.project.materials = {
        facade: currentMaterials.value.facade,
        roof: currentMaterials.value.roof,
    };

    await generateDocument('dpc4', declaration.value);
}

// Debounced generation
let generateTimeout: ReturnType<typeof setTimeout> | null = null;
function scheduleGenerate() {
    if (generateTimeout) clearTimeout(generateTimeout);
    generateTimeout = setTimeout(generatePreview, 500);
}

watch([selectedFacadeMaterial, selectedRoofMaterial, selectedWindowMaterial], () => {
    scheduleGenerate();
});

function selectRALColor(type: 'facade' | 'roof', color: typeof RAL_COLORS[0]) {
    if (type === 'facade') {
        facadeColor.value = color.hex;
    } else {
        roofColor.value = color.hex;
    }
    showColorPicker.value = null;
    scheduleGenerate();
}

function handleContinue() {
    // Save materials to project
    if (declaration.value.project) {
        declaration.value.project.materials = {
            facade: currentMaterials.value.facade,
            roof: currentMaterials.value.roof,
        };
        saveProject(declaration.value.project);
    }

    router.visit(declarationRoutes.recap());
}

onMounted(() => {
    loadFromStorage();

    // Redirect if no project
    if (!hasProject.value) {
        router.visit(declarationRoutes.coupe());
        return;
    }

    // Initialize from existing materials
    if (declaration.value.project?.materials) {
        const facade = FACADE_MATERIALS.find(m => m.label === declaration.value.project?.materials.facade);
        if (facade) selectedFacadeMaterial.value = facade.id;

        const roof = ROOF_MATERIALS.find(m => m.label === declaration.value.project?.materials.roof);
        if (roof) selectedRoofMaterial.value = roof.id;
    }

    // Generate initial preview
    generatePreview();
});
</script>

<template>
    <DeclarationLayout
        title="Plan des Facades"
        :current-step="4"
        :can-go-back="true"
        :can-continue="canContinue"
        :back-route="declarationRoutes.coupe()"
        @continue="handleContinue"
    >
        <StepHeader
            title="Plan des Facades"
            description="Configurez les materiaux et generez les 4 elevations de votre projet"
            :step-number="4"
            document-code="DPC4"
        />

        <div class="grid gap-6 lg:grid-cols-3">
            <!-- Left column: Material Configuration -->
            <div class="space-y-6">
                <!-- Project Summary -->
                <Card v-if="projectSummary">
                    <CardHeader class="pb-3">
                        <CardTitle class="text-base">Dimensions</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div class="grid grid-cols-3 gap-4 text-center">
                            <div>
                                <p class="text-2xl font-bold text-gray-900 dark:text-white">
                                    {{ projectSummary.width }}
                                </p>
                                <p class="text-xs text-gray-500">Largeur (m)</p>
                            </div>
                            <div>
                                <p class="text-2xl font-bold text-gray-900 dark:text-white">
                                    {{ projectSummary.length }}
                                </p>
                                <p class="text-xs text-gray-500">Longueur (m)</p>
                            </div>
                            <div>
                                <p class="text-2xl font-bold text-gray-900 dark:text-white">
                                    {{ projectSummary.height }}
                                </p>
                                <p class="text-xs text-gray-500">Hauteur (m)</p>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <!-- Facade Material -->
                <Card>
                    <CardHeader>
                        <CardTitle class="text-base">Materiau de facade</CardTitle>
                    </CardHeader>
                    <CardContent class="space-y-3">
                        <div class="grid grid-cols-2 gap-2">
                            <button
                                v-for="material in FACADE_MATERIALS"
                                :key="material.id"
                                class="flex items-center gap-2 rounded-lg border p-2 text-left transition-colors"
                                :class="{
                                    'border-blue-500 bg-blue-50 dark:bg-blue-900/20': selectedFacadeMaterial === material.id,
                                    'border-gray-200 hover:border-gray-300 dark:border-gray-700': selectedFacadeMaterial !== material.id,
                                }"
                                @click="selectedFacadeMaterial = material.id"
                            >
                                <div
                                    class="h-6 w-6 rounded border border-gray-300"
                                    :style="{ backgroundColor: material.color }"
                                />
                                <span class="text-sm">{{ material.label }}</span>
                            </button>
                        </div>

                        <Button
                            variant="outline"
                            size="sm"
                            class="w-full"
                            @click="showColorPicker = showColorPicker === 'facade' ? null : 'facade'"
                        >
                            Couleur personnalisee (RAL)
                        </Button>

                        <!-- RAL Color Picker -->
                        <div v-if="showColorPicker === 'facade'" class="rounded-lg border bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800">
                            <p class="mb-2 text-xs font-medium text-gray-500">Couleurs RAL</p>
                            <div class="grid grid-cols-5 gap-2">
                                <button
                                    v-for="color in RAL_COLORS"
                                    :key="color.code"
                                    class="group relative h-8 w-full rounded border border-gray-300 transition-transform hover:scale-110"
                                    :style="{ backgroundColor: color.hex }"
                                    :title="color.name"
                                    @click="selectRALColor('facade', color)"
                                >
                                    <span class="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[8px] opacity-0 transition-opacity group-hover:opacity-100">
                                        {{ color.code }}
                                    </span>
                                </button>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <!-- Roof Material -->
                <Card>
                    <CardHeader>
                        <CardTitle class="text-base">Materiau de toiture</CardTitle>
                    </CardHeader>
                    <CardContent class="space-y-3">
                        <div class="grid grid-cols-2 gap-2">
                            <button
                                v-for="material in ROOF_MATERIALS"
                                :key="material.id"
                                class="flex items-center gap-2 rounded-lg border p-2 text-left transition-colors"
                                :class="{
                                    'border-blue-500 bg-blue-50 dark:bg-blue-900/20': selectedRoofMaterial === material.id,
                                    'border-gray-200 hover:border-gray-300 dark:border-gray-700': selectedRoofMaterial !== material.id,
                                }"
                                @click="selectedRoofMaterial = material.id"
                            >
                                <div
                                    class="h-6 w-6 rounded border border-gray-300"
                                    :style="{ backgroundColor: material.color }"
                                />
                                <span class="text-sm">{{ material.label }}</span>
                            </button>
                        </div>

                        <Button
                            variant="outline"
                            size="sm"
                            class="w-full"
                            @click="showColorPicker = showColorPicker === 'roof' ? null : 'roof'"
                        >
                            Couleur personnalisee (RAL)
                        </Button>

                        <div v-if="showColorPicker === 'roof'" class="rounded-lg border bg-gray-50 p-3 dark:border-gray-700 dark:bg-gray-800">
                            <p class="mb-2 text-xs font-medium text-gray-500">Couleurs RAL</p>
                            <div class="grid grid-cols-5 gap-2">
                                <button
                                    v-for="color in RAL_COLORS"
                                    :key="color.code"
                                    class="group relative h-8 w-full rounded border border-gray-300 transition-transform hover:scale-110"
                                    :style="{ backgroundColor: color.hex }"
                                    :title="color.name"
                                    @click="selectRALColor('roof', color)"
                                >
                                    <span class="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[8px] opacity-0 transition-opacity group-hover:opacity-100">
                                        {{ color.code }}
                                    </span>
                                </button>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <!-- Window Material -->
                <Card>
                    <CardHeader>
                        <CardTitle class="text-base">Menuiseries</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div class="grid grid-cols-2 gap-2">
                            <button
                                v-for="material in WINDOW_MATERIALS"
                                :key="material.id"
                                class="flex items-center gap-2 rounded-lg border p-2 text-left transition-colors"
                                :class="{
                                    'border-blue-500 bg-blue-50 dark:bg-blue-900/20': selectedWindowMaterial === material.id,
                                    'border-gray-200 hover:border-gray-300 dark:border-gray-700': selectedWindowMaterial !== material.id,
                                }"
                                @click="selectedWindowMaterial = material.id"
                            >
                                <div
                                    class="h-6 w-6 rounded border border-gray-300"
                                    :style="{ backgroundColor: material.color }"
                                />
                                <span class="text-sm">{{ material.label }}</span>
                            </button>
                        </div>
                    </CardContent>
                </Card>
            </div>

            <!-- Right columns: Facade Previews (2x2 grid) -->
            <div class="lg:col-span-2">
                <DocumentPreview
                    title="Plan des Facades (DPC4)"
                    description="Vues des 4 facades (Nord, Sud, Est, Ouest)"
                    :svg-content="dpc4Document?.svgContent"
                    :status="dpc4Document?.status || 'pending'"
                    :error-message="dpc4Document?.errorMessage"
                    @regenerate="generatePreview"
                    @download-png="downloadAsPNG('dpc4')"
                    @download-svg="downloadAsSVG('dpc4')"
                />

                <!-- Materials Summary -->
                <Card class="mt-4">
                    <CardHeader class="pb-3">
                        <CardTitle class="text-base">Resume des materiaux</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div class="grid grid-cols-3 gap-4">
                            <div class="flex items-center gap-2">
                                <div
                                    class="h-8 w-8 rounded border border-gray-300"
                                    :style="{ backgroundColor: facadeColor }"
                                />
                                <div>
                                    <p class="text-sm font-medium">Facade</p>
                                    <p class="text-xs text-gray-500">{{ currentMaterials.facade }}</p>
                                </div>
                            </div>
                            <div class="flex items-center gap-2">
                                <div
                                    class="h-8 w-8 rounded border border-gray-300"
                                    :style="{ backgroundColor: roofColor }"
                                />
                                <div>
                                    <p class="text-sm font-medium">Toiture</p>
                                    <p class="text-xs text-gray-500">{{ currentMaterials.roof }}</p>
                                </div>
                            </div>
                            <div class="flex items-center gap-2">
                                <div
                                    class="h-8 w-8 rounded border border-gray-300"
                                    :style="{ backgroundColor: WINDOW_MATERIALS.find(m => m.id === selectedWindowMaterial)?.color }"
                                />
                                <div>
                                    <p class="text-sm font-medium">Menuiseries</p>
                                    <p class="text-xs text-gray-500">{{ currentMaterials.windows }}</p>
                                </div>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <!-- Info box -->
                <Card class="mt-4 border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-900/20">
                    <CardContent class="pt-6">
                        <div class="flex gap-3">
                            <svg class="h-5 w-5 flex-shrink-0 text-amber-600 dark:text-amber-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                            </svg>
                            <div class="text-sm text-amber-700 dark:text-amber-300">
                                <p class="font-medium">Important</p>
                                <p class="mt-1">
                                    Les materiaux et couleurs choisis doivent etre conformes au PLU de votre commune.
                                    Certaines zones peuvent imposer des contraintes specifiques.
                                </p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    </DeclarationLayout>
</template>
