<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';
import { computed, onMounted } from 'vue';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useProjectState } from '@/composables/useProjectState';
import { home } from '@/routes';
import declarationRoutes from '@/routes/declaration';

const { declaration, loadFromStorage, resetDeclaration } = useProjectState();

onMounted(() => {
    loadFromStorage();
});

const steps = computed(() => [
    {
        number: 1,
        title: 'Plan de Situation',
        code: 'DPC1',
        description: 'Localiser le terrain sur la carte cadastrale',
        route: declarationRoutes.situation(),
        isComplete: (declaration.value.parcels?.length || 0) > 0,
        icon: 'map',
    },
    {
        number: 2,
        title: 'Plan de Masse',
        code: 'DPC2',
        description: 'Definir et positionner le projet sur la parcelle',
        route: declarationRoutes.masse(),
        isComplete: !!declaration.value.project?.position,
        canAccess: (declaration.value.parcels?.length || 0) > 0,
        icon: 'layout',
    },
    {
        number: 3,
        title: 'Plan de Coupe',
        code: 'DPC3',
        description: 'Definir les hauteurs et le profil du terrain',
        route: declarationRoutes.coupe(),
        isComplete: false,
        canAccess: !!declaration.value.project?.position,
        icon: 'scissors',
    },
    {
        number: 4,
        title: 'Plan des Facades',
        code: 'DPC4',
        description: 'Generer les 4 elevations du projet',
        route: declarationRoutes.facades(),
        isComplete: false,
        canAccess: !!declaration.value.project?.position,
        icon: 'building',
    },
    {
        number: 5,
        title: 'Recapitulatif',
        code: 'Tous',
        description: 'Telecharger tous les documents',
        route: declarationRoutes.recap(),
        isComplete: false,
        canAccess: !!declaration.value.project?.position,
        icon: 'download',
    },
]);

const currentStep = computed(() => {
    for (let i = steps.value.length - 1; i >= 0; i--) {
        if (steps.value[i].isComplete) {
            return Math.min(i + 2, steps.value.length);
        }
    }
    return 1;
});

const projectSummary = computed(() => {
    const parcels = declaration.value.parcels || [];
    const project = declaration.value.project;

    return {
        hasParcels: parcels.length > 0,
        parcelCount: parcels.length,
        parcelRefs: parcels.map((p) => p.reference).join(', '),
        commune: parcels[0]?.commune || '',
        hasProject: !!project,
        projectType: project?.name || '',
        projectDimensions: project
            ? `${project.width}m x ${project.length}m x ${project.height}m`
            : '',
    };
});

function handleReset(): void {
    if (confirm('Voulez-vous vraiment recommencer ? Toutes les donnees seront perdues.')) {
        resetDeclaration();
    }
}
</script>

<template>
    <Head title="Ma Declaration" />

    <div class="min-h-screen bg-gray-50 dark:bg-gray-900">
        <!-- Header -->
        <header class="border-b border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800">
            <div class="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
                <div class="flex items-center justify-between">
                    <div class="flex items-center gap-4">
                        <Link
                            :href="home()"
                            class="flex items-center gap-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                        >
                            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                            </svg>
                            Retour
                        </Link>
                    </div>
                    <h1 class="text-2xl font-bold text-gray-900 dark:text-white">
                        Ma Declaration Prealable
                    </h1>
                    <Button variant="outline" size="sm" @click="handleReset">
                        Recommencer
                    </Button>
                </div>
            </div>
        </header>

        <main class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
            <!-- Project Summary -->
            <Card v-if="projectSummary.hasParcels" class="mb-8">
                <CardHeader>
                    <CardTitle>Resume du projet</CardTitle>
                    <CardDescription>
                        Informations sur votre declaration en cours
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div class="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                        <div>
                            <p class="text-sm font-medium text-gray-500 dark:text-gray-400">
                                Parcelle(s)
                            </p>
                            <p class="text-lg font-semibold text-gray-900 dark:text-white">
                                {{ projectSummary.parcelRefs }}
                            </p>
                            <p class="text-sm text-gray-500 dark:text-gray-400">
                                {{ projectSummary.commune }}
                            </p>
                        </div>
                        <div v-if="projectSummary.hasProject">
                            <p class="text-sm font-medium text-gray-500 dark:text-gray-400">
                                Type de projet
                            </p>
                            <p class="text-lg font-semibold text-gray-900 dark:text-white">
                                {{ projectSummary.projectType }}
                            </p>
                        </div>
                        <div v-if="projectSummary.hasProject">
                            <p class="text-sm font-medium text-gray-500 dark:text-gray-400">
                                Dimensions
                            </p>
                            <p class="text-lg font-semibold text-gray-900 dark:text-white">
                                {{ projectSummary.projectDimensions }}
                            </p>
                        </div>
                    </div>
                </CardContent>
            </Card>

            <!-- Steps Grid -->
            <div class="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
                <Card
                    v-for="step in steps"
                    :key="step.number"
                    class="relative overflow-hidden transition-shadow hover:shadow-lg"
                    :class="{
                        'ring-2 ring-blue-500': step.number === currentStep,
                        'opacity-50': step.canAccess === false,
                    }"
                >
                    <CardHeader>
                        <div class="flex items-center justify-between">
                            <div class="flex items-center gap-3">
                                <div
                                    class="flex h-10 w-10 items-center justify-center rounded-full"
                                    :class="{
                                        'bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400': step.isComplete,
                                        'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400': !step.isComplete && step.number === currentStep,
                                        'bg-gray-100 text-gray-400 dark:bg-gray-800 dark:text-gray-500': !step.isComplete && step.number !== currentStep,
                                    }"
                                >
                                    <svg v-if="step.isComplete" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                                    </svg>
                                    <span v-else class="text-sm font-semibold">{{ step.number }}</span>
                                </div>
                                <div>
                                    <CardTitle class="text-base">{{ step.title }}</CardTitle>
                                    <span class="text-xs text-gray-500 dark:text-gray-400">
                                        {{ step.code }}
                                    </span>
                                </div>
                            </div>
                        </div>
                        <CardDescription class="mt-2">
                            {{ step.description }}
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <Link
                            :href="step.route"
                            :class="{ 'pointer-events-none': step.canAccess === false }"
                        >
                            <Button
                                :variant="step.isComplete ? 'outline' : 'default'"
                                class="w-full"
                                :disabled="step.canAccess === false"
                            >
                                {{ step.isComplete ? 'Modifier' : step.number === currentStep ? 'Continuer' : 'Commencer' }}
                            </Button>
                        </Link>
                    </CardContent>
                </Card>
            </div>
        </main>
    </div>
</template>
