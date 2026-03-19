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
import { ROOF_TYPE_LABELS } from '@/types/declaration';
import type { RoofType } from '@/types';

const { declaration, loadFromStorage, saveProject } = useProjectState();
const { getDocument, generateDocument, downloadAsPNG, downloadAsSVG } = useDocumentGeneration();

// Form state
const totalHeight = ref(2.5);
const heightGouttereau = ref(2.0);
const floorHeight = ref(0.1);
const selectedRoofType = ref<RoofType>('gable');
const terrainSlope = ref<'flat' | 'gentle' | 'steep'>('flat');
const existingBuildingHeight = ref<number | null>(null);

// Computed
const hasProject = computed(() => !!declaration.value.project);
const dpc3Document = computed(() => getDocument('dpc3'));

const canContinue = computed(() => {
    return hasProject.value && totalHeight.value > 0;
});

const projectSummary = computed(() => {
    if (!declaration.value.project) return null;
    return {
        name: declaration.value.project.name,
        width: declaration.value.project.width,
        length: declaration.value.project.length,
        surface: declaration.value.project.width * declaration.value.project.length,
    };
});

const roofHeightDelta = computed(() => {
    return totalHeight.value - heightGouttereau.value;
});

// Generate preview when values change
async function generatePreview() {
    if (!declaration.value.project) return;

    // Update project with form values
    declaration.value.project.height = totalHeight.value;
    declaration.value.project.heightGouttereau = heightGouttereau.value;
    declaration.value.project.floorHeight = floorHeight.value;
    declaration.value.project.roofType = selectedRoofType.value;

    await generateDocument('dpc3', declaration.value);
}

// Debounced generation
let generateTimeout: ReturnType<typeof setTimeout> | null = null;
function scheduleGenerate() {
    if (generateTimeout) clearTimeout(generateTimeout);
    generateTimeout = setTimeout(generatePreview, 500);
}

// Watch for changes
watch([totalHeight, heightGouttereau, floorHeight, selectedRoofType], () => {
    scheduleGenerate();
});

function handleContinue() {
    // Save project with updated values
    if (declaration.value.project) {
        declaration.value.project.height = totalHeight.value;
        declaration.value.project.heightGouttereau = heightGouttereau.value;
        declaration.value.project.floorHeight = floorHeight.value;
        declaration.value.project.roofType = selectedRoofType.value;
        saveProject(declaration.value.project);
    }

    router.visit(declarationRoutes.facades());
}

onMounted(() => {
    loadFromStorage();

    // Redirect if no project
    if (!hasProject.value) {
        router.visit(declarationRoutes.masse());
        return;
    }

    // Initialize form with project values
    if (declaration.value.project) {
        totalHeight.value = declaration.value.project.height;
        heightGouttereau.value = declaration.value.project.heightGouttereau || declaration.value.project.height * 0.7;
        floorHeight.value = declaration.value.project.floorHeight;
        selectedRoofType.value = declaration.value.project.roofType;
    }

    // Generate initial preview
    generatePreview();
});
</script>

<template>
    <DeclarationLayout
        title="Plan de Coupe"
        :current-step="3"
        :can-go-back="true"
        :can-continue="canContinue"
        :back-route="declarationRoutes.masse()"
        @continue="handleContinue"
    >
        <StepHeader
            title="Plan de Coupe"
            description="Definissez les hauteurs et le profil de votre construction"
            :step-number="3"
            document-code="DPC3"
        />

        <div class="grid gap-6 lg:grid-cols-2">
            <!-- Left column: Form -->
            <div class="space-y-6">
                <!-- Project Summary -->
                <Card v-if="projectSummary">
                    <CardHeader class="pb-3">
                        <CardTitle class="text-base">Projet</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div class="flex items-center justify-between">
                            <div>
                                <p class="font-medium text-gray-900 dark:text-white">
                                    {{ projectSummary.name }}
                                </p>
                                <p class="text-sm text-gray-500 dark:text-gray-400">
                                    {{ projectSummary.width }}m x {{ projectSummary.length }}m = {{ projectSummary.surface.toFixed(2) }} m²
                                </p>
                            </div>
                            <div class="rounded-lg bg-blue-50 px-3 py-2 dark:bg-blue-900/20">
                                <span class="text-sm font-medium text-blue-700 dark:text-blue-300">
                                    {{ projectSummary.surface.toFixed(1) }} m²
                                </span>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <!-- Heights Configuration -->
                <Card>
                    <CardHeader>
                        <CardTitle class="text-base">Hauteurs</CardTitle>
                        <CardDescription>
                            Les hauteurs sont mesurees depuis le terrain naturel
                        </CardDescription>
                    </CardHeader>
                    <CardContent class="space-y-4">
                        <div class="grid grid-cols-2 gap-4">
                            <div>
                                <Label>Hauteur totale (m)</Label>
                                <Input
                                    v-model.number="totalHeight"
                                    type="number"
                                    step="0.1"
                                    min="0.5"
                                    max="12"
                                    class="mt-1"
                                />
                                <p class="mt-1 text-xs text-gray-500">Au point le plus haut</p>
                            </div>
                            <div>
                                <Label>Hauteur a l'egout (m)</Label>
                                <Input
                                    v-model.number="heightGouttereau"
                                    type="number"
                                    step="0.1"
                                    min="0.5"
                                    :max="totalHeight"
                                    class="mt-1"
                                />
                                <p class="mt-1 text-xs text-gray-500">Hauteur des murs</p>
                            </div>
                        </div>

                        <div>
                            <Label>Hauteur du plancher (m)</Label>
                            <Input
                                v-model.number="floorHeight"
                                type="number"
                                step="0.05"
                                min="0"
                                max="1"
                                class="mt-1"
                            />
                            <p class="mt-1 text-xs text-gray-500">
                                Elevation du plancher par rapport au terrain naturel
                            </p>
                        </div>

                        <!-- Visual height indicator -->
                        <div class="mt-4 rounded-lg bg-gray-50 p-4 dark:bg-gray-800">
                            <div class="flex items-end justify-center gap-8">
                                <!-- Height visualization -->
                                <div class="relative flex flex-col items-center">
                                    <div
                                        class="relative w-24 bg-gray-200 dark:bg-gray-700"
                                        :style="{ height: `${totalHeight * 30}px` }"
                                    >
                                        <!-- Roof part -->
                                        <div
                                            class="absolute top-0 left-0 w-full bg-orange-200 dark:bg-orange-900/50"
                                            :style="{ height: `${roofHeightDelta * 30}px` }"
                                        />
                                        <!-- Wall part -->
                                        <div
                                            class="absolute bottom-0 left-0 w-full bg-blue-200 dark:bg-blue-900/50"
                                            :style="{ height: `${(heightGouttereau) * 30}px`, bottom: `${floorHeight * 30}px` }"
                                        />
                                        <!-- Floor -->
                                        <div
                                            v-if="floorHeight > 0"
                                            class="absolute bottom-0 left-0 w-full bg-gray-300 dark:bg-gray-600"
                                            :style="{ height: `${floorHeight * 30}px` }"
                                        />
                                    </div>
                                    <!-- Ground line -->
                                    <div class="mt-1 h-1 w-32 bg-amber-700" />
                                </div>

                                <!-- Labels -->
                                <div class="text-sm">
                                    <div class="flex items-center gap-2">
                                        <div class="h-3 w-3 rounded bg-orange-200 dark:bg-orange-900/50" />
                                        <span>Toiture: {{ roofHeightDelta.toFixed(2) }}m</span>
                                    </div>
                                    <div class="mt-2 flex items-center gap-2">
                                        <div class="h-3 w-3 rounded bg-blue-200 dark:bg-blue-900/50" />
                                        <span>Murs: {{ heightGouttereau.toFixed(2) }}m</span>
                                    </div>
                                    <div v-if="floorHeight > 0" class="mt-2 flex items-center gap-2">
                                        <div class="h-3 w-3 rounded bg-gray-300 dark:bg-gray-600" />
                                        <span>Plancher: {{ floorHeight.toFixed(2) }}m</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <!-- Roof Type -->
                <Card>
                    <CardHeader>
                        <CardTitle class="text-base">Type de toiture</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3">
                            <button
                                v-for="(label, type) in ROOF_TYPE_LABELS"
                                :key="type"
                                class="flex flex-col items-center gap-2 rounded-lg border p-3 transition-colors"
                                :class="{
                                    'border-blue-500 bg-blue-50 dark:bg-blue-900/20': selectedRoofType === type,
                                    'border-gray-200 hover:border-gray-300 dark:border-gray-700 dark:hover:border-gray-600': selectedRoofType !== type,
                                }"
                                @click="selectedRoofType = type as RoofType"
                            >
                                <!-- Roof icon -->
                                <svg class="h-8 w-8 text-gray-600 dark:text-gray-400" viewBox="0 0 40 30" fill="none">
                                    <template v-if="type === 'flat'">
                                        <rect x="5" y="10" width="30" height="15" stroke="currentColor" stroke-width="2" fill="none"/>
                                    </template>
                                    <template v-else-if="type === 'gable'">
                                        <path d="M5 25 L5 15 L20 5 L35 15 L35 25 Z" stroke="currentColor" stroke-width="2" fill="none"/>
                                    </template>
                                    <template v-else-if="type === 'shed'">
                                        <path d="M5 25 L5 8 L35 15 L35 25 Z" stroke="currentColor" stroke-width="2" fill="none"/>
                                    </template>
                                    <template v-else-if="type === 'hip'">
                                        <path d="M5 25 L5 15 L20 5 L35 15 L35 25 Z" stroke="currentColor" stroke-width="2" fill="none"/>
                                        <path d="M20 5 L20 15" stroke="currentColor" stroke-width="1" stroke-dasharray="2,2"/>
                                    </template>
                                    <template v-else-if="type === 'mansard'">
                                        <path d="M5 25 L5 15 L10 12 L10 8 L30 8 L30 12 L35 15 L35 25 Z" stroke="currentColor" stroke-width="2" fill="none"/>
                                    </template>
                                </svg>
                                <span class="text-xs text-center">{{ label }}</span>
                            </button>
                        </div>
                    </CardContent>
                </Card>

                <!-- Terrain Configuration -->
                <Card>
                    <CardHeader>
                        <CardTitle class="text-base">Configuration du terrain</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div class="space-y-4">
                            <div>
                                <Label>Pente du terrain</Label>
                                <div class="mt-2 grid grid-cols-3 gap-2">
                                    <button
                                        v-for="slope in [{ id: 'flat', label: 'Plat' }, { id: 'gentle', label: 'Faible pente' }, { id: 'steep', label: 'Forte pente' }]"
                                        :key="slope.id"
                                        class="rounded-lg border p-2 text-center text-sm transition-colors"
                                        :class="{
                                            'border-blue-500 bg-blue-50 dark:bg-blue-900/20': terrainSlope === slope.id,
                                            'border-gray-200 hover:border-gray-300 dark:border-gray-700': terrainSlope !== slope.id,
                                        }"
                                        @click="terrainSlope = slope.id as typeof terrainSlope"
                                    >
                                        {{ slope.label }}
                                    </button>
                                </div>
                            </div>

                            <div>
                                <Label>Hauteur batiment existant (optionnel)</Label>
                                <Input
                                    v-model.number="existingBuildingHeight"
                                    type="number"
                                    step="0.1"
                                    min="0"
                                    placeholder="Laisser vide si aucun"
                                    class="mt-1"
                                />
                                <p class="mt-1 text-xs text-gray-500">
                                    Si votre projet est adjacent a un batiment existant
                                </p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            <!-- Right column: Preview -->
            <div class="space-y-4">
                <DocumentPreview
                    title="Plan de Coupe (DPC3)"
                    description="Coupe transversale du projet"
                    :svg-content="dpc3Document?.svgContent"
                    :status="dpc3Document?.status || 'pending'"
                    :error-message="dpc3Document?.errorMessage"
                    @regenerate="generatePreview"
                    @download-png="downloadAsPNG('dpc3')"
                    @download-svg="downloadAsSVG('dpc3')"
                />

                <!-- Height Summary -->
                <Card>
                    <CardHeader class="pb-3">
                        <CardTitle class="text-base">Resume des cotes</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <dl class="space-y-2 text-sm">
                            <div class="flex justify-between">
                                <dt class="text-gray-500 dark:text-gray-400">Hauteur totale</dt>
                                <dd class="font-medium">{{ totalHeight.toFixed(2) }} m</dd>
                            </div>
                            <div class="flex justify-between">
                                <dt class="text-gray-500 dark:text-gray-400">Hauteur a l'egout</dt>
                                <dd class="font-medium">{{ heightGouttereau.toFixed(2) }} m</dd>
                            </div>
                            <div class="flex justify-between">
                                <dt class="text-gray-500 dark:text-gray-400">Hauteur toiture</dt>
                                <dd class="font-medium">{{ roofHeightDelta.toFixed(2) }} m</dd>
                            </div>
                            <div class="flex justify-between">
                                <dt class="text-gray-500 dark:text-gray-400">Hauteur plancher</dt>
                                <dd class="font-medium">{{ floorHeight.toFixed(2) }} m</dd>
                            </div>
                            <div class="flex justify-between border-t pt-2 dark:border-gray-700">
                                <dt class="text-gray-500 dark:text-gray-400">Type de toiture</dt>
                                <dd class="font-medium">{{ ROOF_TYPE_LABELS[selectedRoofType] }}</dd>
                            </div>
                        </dl>
                    </CardContent>
                </Card>

                <!-- Info box -->
                <Card class="border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-900/20">
                    <CardContent class="pt-6">
                        <div class="flex gap-3">
                            <svg class="h-5 w-5 flex-shrink-0 text-blue-600 dark:text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            <div class="text-sm text-blue-700 dark:text-blue-300">
                                <p class="font-medium">Conseil</p>
                                <p class="mt-1">
                                    La hauteur totale ne doit generalement pas depasser 12m en zone urbaine.
                                    Verifiez le PLU de votre commune.
                                </p>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    </DeclarationLayout>
</template>
