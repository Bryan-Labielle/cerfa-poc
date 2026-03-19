<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { router } from '@inertiajs/vue3';
import DeclarationLayout from '@/layouts/declaration/DeclarationLayout.vue';
import { StepHeader, DocumentPreview, DownloadButtons } from '@/components/declaration';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useProjectState } from '@/composables/useProjectState';
import { useDocumentGeneration, type DocumentType } from '@/composables/useDocumentGeneration';
import { home } from '@/routes';
import declarationRoutes from '@/routes/declaration';

const { declaration, loadFromStorage, resetDeclaration } = useProjectState();
const {
    allDocuments,
    readyDocuments,
    hasAllRequiredDocuments,
    generationProgress,
    isGenerating,
    generateAllDocuments,
    getDocument,
    regenerateDocument,
    downloadAsPNG,
    downloadAsSVG,
    downloadAllAsZip,
} = useDocumentGeneration();

// Local state
const isDownloadingAll = ref(false);

// Computed
const hasParcels = computed(() => (declaration.value.parcels?.length || 0) > 0);
const hasProject = computed(() => !!declaration.value.project);

const projectSummary = computed(() => {
    if (!hasParcels.value) return null;

    const parcels = declaration.value.parcels || [];
    const project = declaration.value.project;

    return {
        parcels: parcels.map(p => p.reference).join(', '),
        commune: parcels[0]?.commune || '',
        totalSurface: parcels.reduce((s, p) => s + (p.surface || 0), 0),
        projectName: project?.name || '',
        projectDimensions: project
            ? `${project.width}m x ${project.length}m x ${project.height}m`
            : '',
        projectSurface: project ? project.width * project.length : 0,
        materials: project?.materials || { facade: 'Non defini', roof: 'Non defini' },
        cotationsCount: declaration.value.cotations?.length || 0,
    };
});

const documentsStatus = computed(() => {
    const docs = [
        { type: 'dpc1' as DocumentType, name: 'Plan de Situation (1:2000)', code: 'DPC1' },
        { type: 'dpc1_25000' as DocumentType, name: 'Plan de Situation (1:25000)', code: 'DPC1' },
        { type: 'dpc2' as DocumentType, name: 'Plan de Masse', code: 'DPC2' },
        { type: 'dpc3' as DocumentType, name: 'Plan de Coupe', code: 'DPC3' },
        { type: 'dpc4' as DocumentType, name: 'Plan des Facades', code: 'DPC4' },
    ];

    return docs.map(doc => {
        const generated = getDocument(doc.type);
        return {
            ...doc,
            status: generated?.status || 'pending',
            svgContent: generated?.svgContent,
            errorMessage: generated?.errorMessage,
        };
    });
});

const readyCount = computed(() => readyDocuments.value.length);
const totalCount = computed(() => allDocuments.value.length);

async function handleGenerateAll() {
    await generateAllDocuments(declaration.value);
}

async function handleRegenerate(type: DocumentType) {
    await regenerateDocument(type, declaration.value);
}

async function handleDownloadAll() {
    isDownloadingAll.value = true;
    try {
        await downloadAllAsZip();
    } finally {
        isDownloadingAll.value = false;
    }
}

function handleNewProject() {
    if (confirm('Voulez-vous vraiment creer un nouveau projet ? Le projet actuel sera conserve dans le navigateur.')) {
        resetDeclaration();
        router.visit(home());
    }
}

onMounted(() => {
    loadFromStorage();

    // Redirect if no project
    if (!hasProject.value) {
        router.visit(declarationRoutes.facades());
        return;
    }

    // Generate all documents on load
    handleGenerateAll();
});
</script>

<template>
    <DeclarationLayout
        title="Recapitulatif"
        :current-step="5"
        :can-go-back="true"
        :can-continue="false"
        :show-navigation="false"
        :back-route="declarationRoutes.facades()"
    >
        <StepHeader
            title="Recapitulatif"
            description="Telechargez tous vos documents de declaration prealable"
            :step-number="5"
            document-code="Tous"
        />

        <div class="grid gap-6 lg:grid-cols-3">
            <!-- Left column: Project Summary -->
            <div class="space-y-6">
                <!-- Project Info -->
                <Card v-if="projectSummary">
                    <CardHeader>
                        <CardTitle class="text-base">Resume du projet</CardTitle>
                    </CardHeader>
                    <CardContent class="space-y-4">
                        <div>
                            <p class="text-sm font-medium text-gray-500 dark:text-gray-400">Parcelle(s)</p>
                            <p class="font-semibold text-gray-900 dark:text-white">{{ projectSummary.parcels }}</p>
                            <p class="text-sm text-gray-500">{{ projectSummary.commune }}</p>
                        </div>

                        <div class="grid grid-cols-2 gap-4">
                            <div>
                                <p class="text-sm font-medium text-gray-500 dark:text-gray-400">Surface terrain</p>
                                <p class="font-semibold text-gray-900 dark:text-white">
                                    {{ projectSummary.totalSurface.toLocaleString() }} m²
                                </p>
                            </div>
                            <div>
                                <p class="text-sm font-medium text-gray-500 dark:text-gray-400">Surface projet</p>
                                <p class="font-semibold text-gray-900 dark:text-white">
                                    {{ projectSummary.projectSurface.toFixed(2) }} m²
                                </p>
                            </div>
                        </div>

                        <div>
                            <p class="text-sm font-medium text-gray-500 dark:text-gray-400">Construction</p>
                            <p class="font-semibold text-gray-900 dark:text-white">{{ projectSummary.projectName }}</p>
                            <p class="text-sm text-gray-500">{{ projectSummary.projectDimensions }}</p>
                        </div>

                        <div class="grid grid-cols-2 gap-4">
                            <div>
                                <p class="text-sm font-medium text-gray-500 dark:text-gray-400">Facade</p>
                                <p class="text-sm text-gray-900 dark:text-white">{{ projectSummary.materials.facade }}</p>
                            </div>
                            <div>
                                <p class="text-sm font-medium text-gray-500 dark:text-gray-400">Toiture</p>
                                <p class="text-sm text-gray-900 dark:text-white">{{ projectSummary.materials.roof }}</p>
                            </div>
                        </div>

                        <div>
                            <p class="text-sm font-medium text-gray-500 dark:text-gray-400">Cotations</p>
                            <p class="text-sm text-gray-900 dark:text-white">{{ projectSummary.cotationsCount }} / 3 obligatoires</p>
                        </div>
                    </CardContent>
                </Card>

                <!-- Generation Progress -->
                <Card>
                    <CardHeader>
                        <CardTitle class="text-base">Documents</CardTitle>
                        <CardDescription>
                            {{ readyCount }} / {{ totalCount }} documents prets
                        </CardDescription>
                    </CardHeader>
                    <CardContent class="space-y-4">
                        <!-- Progress bar -->
                        <div>
                            <div class="mb-2 flex justify-between text-sm">
                                <span class="text-gray-500">Progression</span>
                                <span class="font-medium">{{ generationProgress }}%</span>
                            </div>
                            <div class="h-2 w-full overflow-hidden rounded-full bg-gray-200 dark:bg-gray-700">
                                <div
                                    class="h-full bg-blue-600 transition-all duration-500"
                                    :style="{ width: `${generationProgress}%` }"
                                />
                            </div>
                        </div>

                        <!-- Document list -->
                        <ul class="space-y-2">
                            <li
                                v-for="doc in documentsStatus"
                                :key="doc.type"
                                class="flex items-center justify-between rounded-lg border p-2 dark:border-gray-700"
                            >
                                <div class="flex items-center gap-2">
                                    <span
                                        class="inline-flex h-5 w-5 items-center justify-center rounded-full text-xs"
                                        :class="{
                                            'bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400': doc.status === 'ready',
                                            'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400': doc.status === 'generating',
                                            'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400': doc.status === 'error',
                                            'bg-gray-100 text-gray-400 dark:bg-gray-800 dark:text-gray-500': doc.status === 'pending',
                                        }"
                                    >
                                        <svg v-if="doc.status === 'ready'" class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                                        </svg>
                                        <svg v-else-if="doc.status === 'generating'" class="h-3 w-3 animate-spin" fill="none" viewBox="0 0 24 24">
                                            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                                            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                        </svg>
                                        <svg v-else-if="doc.status === 'error'" class="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                                        </svg>
                                        <span v-else>-</span>
                                    </span>
                                    <span class="text-sm">{{ doc.name }}</span>
                                </div>
                                <span class="text-xs text-gray-500">{{ doc.code }}</span>
                            </li>
                        </ul>

                        <!-- Actions -->
                        <div class="space-y-2 pt-2">
                            <Button
                                class="w-full"
                                :disabled="isGenerating"
                                @click="handleGenerateAll"
                            >
                                <svg v-if="isGenerating" class="mr-2 h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" />
                                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                                </svg>
                                {{ isGenerating ? 'Generation...' : 'Regenerer tous' }}
                            </Button>

                            <Button
                                variant="outline"
                                class="w-full gap-2"
                                :disabled="!hasAllRequiredDocuments || isDownloadingAll"
                                @click="handleDownloadAll"
                            >
                                <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                </svg>
                                Telecharger tout (PNG)
                            </Button>
                        </div>
                    </CardContent>
                </Card>

                <!-- New Project -->
                <Card>
                    <CardContent class="pt-6">
                        <Button variant="outline" class="w-full" @click="handleNewProject">
                            Nouveau projet
                        </Button>
                    </CardContent>
                </Card>
            </div>

            <!-- Right columns: Document Previews -->
            <div class="lg:col-span-2 space-y-4">
                <!-- Documents Grid -->
                <div class="grid gap-4 md:grid-cols-2">
                    <DocumentPreview
                        v-for="doc in documentsStatus"
                        :key="doc.type"
                        :title="doc.name"
                        :description="`Document ${doc.code}`"
                        :svg-content="doc.svgContent"
                        :status="doc.status"
                        :error-message="doc.errorMessage"
                        @regenerate="handleRegenerate(doc.type)"
                        @download-png="downloadAsPNG(doc.type)"
                        @download-svg="downloadAsSVG(doc.type)"
                    />
                </div>

                <!-- Next Steps -->
                <Card class="border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-900/20">
                    <CardHeader>
                        <CardTitle class="flex items-center gap-2 text-green-800 dark:text-green-200">
                            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            Prochaines etapes
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ol class="ml-4 list-decimal space-y-2 text-sm text-green-700 dark:text-green-300">
                            <li>Telechargez tous les documents generes (PNG ou SVG)</li>
                            <li>Imprimez les plans a l'echelle indiquee</li>
                            <li>Remplissez le formulaire CERFA 13703</li>
                            <li>Constituez votre dossier complet</li>
                            <li>Deposez le dossier en mairie ou sur le guichet unique</li>
                        </ol>

                        <div class="mt-4 rounded-lg bg-green-100 p-3 dark:bg-green-900/40">
                            <p class="text-sm font-medium text-green-800 dark:text-green-200">
                                Delai d'instruction
                            </p>
                            <p class="mt-1 text-sm text-green-700 dark:text-green-300">
                                La declaration prealable est generalement instruite en 1 mois.
                                Sans reponse de la mairie, elle est consideree comme acceptee.
                            </p>
                        </div>
                    </CardContent>
                </Card>

                <!-- Links -->
                <Card>
                    <CardHeader>
                        <CardTitle class="text-base">Ressources utiles</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <ul class="space-y-2">
                            <li>
                                <a
                                    href="https://www.service-public.fr/particuliers/vosdroits/F17578"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    class="flex items-center gap-2 text-sm text-blue-600 hover:underline dark:text-blue-400"
                                >
                                    <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                    </svg>
                                    Declaration prealable de travaux (Service Public)
                                </a>
                            </li>
                            <li>
                                <a
                                    href="https://www.formulaires.service-public.fr/gf/cerfa_13703.do"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    class="flex items-center gap-2 text-sm text-blue-600 hover:underline dark:text-blue-400"
                                >
                                    <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                    </svg>
                                    Formulaire CERFA 13703 (PDF)
                                </a>
                            </li>
                            <li>
                                <a
                                    href="https://www.geoportail.gouv.fr/"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    class="flex items-center gap-2 text-sm text-blue-600 hover:underline dark:text-blue-400"
                                >
                                    <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                    </svg>
                                    Geoportail (plans et cartes)
                                </a>
                            </li>
                        </ul>
                    </CardContent>
                </Card>
            </div>
        </div>
    </DeclarationLayout>
</template>
