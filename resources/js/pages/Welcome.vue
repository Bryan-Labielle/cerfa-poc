<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';
import { computed, onMounted, ref } from 'vue';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { dashboard, login, register } from '@/routes';
import declaration from '@/routes/declaration';
import { DECLARATION_STORAGE_KEY } from '@/types/declaration';

withDefaults(
    defineProps<{
        canRegister: boolean;
    }>(),
    {
        canRegister: true,
    },
);

const hasExistingProject = ref(false);
const existingProjectInfo = ref<{
    commune?: string;
    parcels?: number;
    lastUpdated?: string;
} | null>(null);

onMounted(() => {
    const stored = localStorage.getItem(DECLARATION_STORAGE_KEY);
    if (stored) {
        try {
            const data = JSON.parse(stored);
            if (data.parcels?.length > 0 || data.parcel) {
                hasExistingProject.value = true;
                existingProjectInfo.value = {
                    commune: data.parcels?.[0]?.commune || data.parcel?.commune,
                    parcels: data.parcels?.length || (data.parcel ? 1 : 0),
                    lastUpdated: data.updatedAt
                        ? new Date(data.updatedAt).toLocaleDateString('fr-FR')
                        : undefined,
                };
            }
        } catch {
            // Ignore parsing errors
        }
    }
});

const steps = [
    {
        number: 1,
        title: 'Plan de Situation',
        code: 'DPC1',
        description: 'Recherchez votre adresse et selectionnez vos parcelles cadastrales',
        icon: `<svg class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>`,
    },
    {
        number: 2,
        title: 'Plan de Masse',
        code: 'DPC2',
        description: 'Definissez et positionnez votre construction sur la parcelle',
        icon: `<svg class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z" />
        </svg>`,
    },
    {
        number: 3,
        title: 'Plan de Coupe',
        code: 'DPC3',
        description: 'Indiquez les hauteurs et le profil de votre projet',
        icon: `<svg class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M14.121 14.121L19 19m-7-7l7-7m-7 7l-2.879 2.879M12 12L9.121 9.121m0 5.758a3 3 0 10-4.243 4.243 3 3 0 004.243-4.243zm0-5.758a3 3 0 10-4.243-4.243 3 3 0 004.243 4.243z" />
        </svg>`,
    },
    {
        number: 4,
        title: 'Plan des Facades',
        code: 'DPC4',
        description: 'Generez les 4 elevations de votre construction',
        icon: `<svg class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>`,
    },
    {
        number: 5,
        title: 'Telechargement',
        code: 'Tous',
        description: 'Recuperez tous vos documents prets pour le depot',
        icon: `<svg class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
        </svg>`,
    },
];

const features = [
    {
        title: 'Gratuit',
        description: 'Aucun frais cache, service entierement gratuit',
        icon: `<svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>`,
    },
    {
        title: 'Simple',
        description: 'Interface guidee pas a pas, aucune competence requise',
        icon: `<svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>`,
    },
    {
        title: 'Officiel',
        description: 'Documents conformes aux exigences du CERFA 13703',
        icon: `<svg class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
        </svg>`,
    },
];
</script>

<template>
    <Head title="Declaration Prealable - CERFA 13703">
        <link rel="preconnect" href="https://rsms.me/" />
        <link rel="stylesheet" href="https://rsms.me/inter/inter.css" />
    </Head>

    <div class="min-h-screen bg-gradient-to-b from-gray-50 to-white dark:from-gray-900 dark:to-gray-800">
        <!-- Navigation -->
        <nav class="border-b border-gray-200 bg-white/80 backdrop-blur-sm dark:border-gray-700 dark:bg-gray-900/80">
            <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div class="flex h-16 items-center justify-between">
                    <div class="flex items-center gap-2">
                        <svg class="h-8 w-8 text-blue-600 dark:text-blue-400" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M3 9L12 2L21 9V20C21 20.5304 20.7893 21.0391 20.4142 21.4142C20.0391 21.7893 19.5304 22 19 22H5C4.46957 22 3.96086 21.7893 3.58579 21.4142C3.21071 21.0391 3 20.5304 3 20V9Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                            <path d="M9 22V12H15V22" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                        <span class="text-xl font-bold text-gray-900 dark:text-white">CERFA 13703</span>
                    </div>

                    <div class="flex items-center gap-4">
                        <Link
                            v-if="$page.props.auth.user"
                            :href="dashboard()"
                            class="text-sm font-medium text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
                        >
                            Dashboard
                        </Link>
                        <template v-else>
                            <Link
                                :href="login()"
                                class="text-sm font-medium text-gray-700 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
                            >
                                Connexion
                            </Link>
                            <Link
                                v-if="canRegister"
                                :href="register()"
                            >
                                <Button size="sm">Inscription</Button>
                            </Link>
                        </template>
                    </div>
                </div>
            </div>
        </nav>

        <!-- Hero Section -->
        <section class="relative overflow-hidden">
            <div class="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
                <div class="text-center">
                    <h1 class="text-4xl font-bold tracking-tight text-gray-900 sm:text-5xl md:text-6xl dark:text-white">
                        <span class="block">Generez vos plans</span>
                        <span class="block text-blue-600 dark:text-blue-400">Declaration Prealable</span>
                    </h1>
                    <p class="mx-auto mt-6 max-w-2xl text-lg text-gray-600 dark:text-gray-300">
                        Creez facilement tous les documents necessaires pour votre declaration prealable de travaux
                        (CERFA 13703). Plans de situation, de masse, de coupe et des facades en quelques clics.
                    </p>

                    <div class="mt-10 flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
                        <Link :href="declaration.situation.url({ query: { new: 'true' } })">
                            <Button size="lg" class="w-full gap-2 sm:w-auto">
                                <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                                </svg>
                                Commencer ma declaration
                            </Button>
                        </Link>

                        <Link
                            v-if="hasExistingProject"
                            :href="declaration.index()"
                        >
                            <Button variant="outline" size="lg" class="w-full gap-2 sm:w-auto">
                                <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                </svg>
                                Reprendre mon projet
                            </Button>
                        </Link>
                    </div>

                    <!-- Existing project card -->
                    <div v-if="hasExistingProject && existingProjectInfo" class="mx-auto mt-6 max-w-md">
                        <Card class="border-blue-200 bg-blue-50 dark:border-blue-800 dark:bg-blue-900/20">
                            <CardContent class="flex items-center gap-4 p-4">
                                <div class="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 dark:bg-blue-900/50">
                                    <svg class="h-5 w-5 text-blue-600 dark:text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                    </svg>
                                </div>
                                <div class="flex-1 text-left">
                                    <p class="text-sm font-medium text-blue-900 dark:text-blue-100">
                                        Projet en cours
                                    </p>
                                    <p class="text-xs text-blue-700 dark:text-blue-300">
                                        {{ existingProjectInfo.commune || 'Non defini' }}
                                        <span v-if="existingProjectInfo.parcels">
                                            - {{ existingProjectInfo.parcels }} parcelle(s)
                                        </span>
                                    </p>
                                </div>
                                <span v-if="existingProjectInfo.lastUpdated" class="text-xs text-blue-600 dark:text-blue-400">
                                    {{ existingProjectInfo.lastUpdated }}
                                </span>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>
        </section>

        <!-- Features -->
        <section class="border-y border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800">
            <div class="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
                <div class="grid gap-8 md:grid-cols-3">
                    <div
                        v-for="feature in features"
                        :key="feature.title"
                        class="flex items-start gap-4"
                    >
                        <div class="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400" v-html="feature.icon" />
                        <div>
                            <h3 class="text-lg font-semibold text-gray-900 dark:text-white">
                                {{ feature.title }}
                            </h3>
                            <p class="mt-1 text-sm text-gray-600 dark:text-gray-400">
                                {{ feature.description }}
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </section>

        <!-- Process Timeline -->
        <section class="py-16 sm:py-24">
            <div class="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                <div class="text-center">
                    <h2 class="text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl dark:text-white">
                        Comment ca marche ?
                    </h2>
                    <p class="mx-auto mt-4 max-w-2xl text-lg text-gray-600 dark:text-gray-400">
                        5 etapes simples pour generer tous vos documents
                    </p>
                </div>

                <div class="mt-16">
                    <!-- Desktop Timeline -->
                    <div class="hidden lg:block">
                        <div class="relative">
                            <!-- Line -->
                            <div class="absolute top-12 left-0 h-0.5 w-full bg-gray-200 dark:bg-gray-700" />

                            <div class="relative grid grid-cols-5 gap-4">
                                <div
                                    v-for="step in steps"
                                    :key="step.number"
                                    class="flex flex-col items-center"
                                >
                                    <div class="relative z-10 flex h-24 w-24 items-center justify-center rounded-full bg-white text-blue-600 shadow-lg ring-4 ring-white dark:bg-gray-800 dark:text-blue-400 dark:ring-gray-800" v-html="step.icon" />
                                    <div class="mt-4 text-center">
                                        <span class="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
                                            {{ step.code }}
                                        </span>
                                        <h3 class="mt-2 text-lg font-semibold text-gray-900 dark:text-white">
                                            {{ step.title }}
                                        </h3>
                                        <p class="mt-1 text-sm text-gray-600 dark:text-gray-400">
                                            {{ step.description }}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Mobile Timeline -->
                    <div class="lg:hidden">
                        <div class="space-y-8">
                            <div
                                v-for="step in steps"
                                :key="step.number"
                                class="relative flex gap-4"
                            >
                                <div class="flex flex-col items-center">
                                    <div class="flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400" v-html="step.icon" />
                                    <div
                                        v-if="step.number < 5"
                                        class="mt-2 h-full w-0.5 bg-gray-200 dark:bg-gray-700"
                                    />
                                </div>
                                <div class="flex-1 pb-8">
                                    <span class="inline-flex items-center rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
                                        {{ step.code }}
                                    </span>
                                    <h3 class="mt-2 text-lg font-semibold text-gray-900 dark:text-white">
                                        {{ step.title }}
                                    </h3>
                                    <p class="mt-1 text-sm text-gray-600 dark:text-gray-400">
                                        {{ step.description }}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- CTA -->
                <div class="mt-16 text-center">
                    <Link :href="declaration.situation.url({ query: { new: 'true' } })">
                        <Button size="lg" class="gap-2">
                            Commencer maintenant
                            <svg class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 8l4 4m0 0l-4 4m4-4H3" />
                            </svg>
                        </Button>
                    </Link>
                </div>
            </div>
        </section>

        <!-- Footer -->
        <footer class="border-t border-gray-200 bg-gray-50 dark:border-gray-700 dark:bg-gray-900">
            <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <div class="flex flex-col items-center justify-between gap-4 sm:flex-row">
                    <div class="flex items-center gap-2 text-gray-500 dark:text-gray-400">
                        <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <path d="M3 9L12 2L21 9V20C21 20.5304 20.7893 21.0391 20.4142 21.4142C20.0391 21.7893 19.5304 22 19 22H5C4.46957 22 3.96086 21.7893 3.58579 21.4142C3.21071 21.0391 3 20.5304 3 20V9Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                            <path d="M9 22V12H15V22" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                        <span class="text-sm">CERFA 13703 - Declaration Prealable</span>
                    </div>
                    <p class="text-sm text-gray-500 dark:text-gray-400">
                        Projet open source - POC Demonstration
                    </p>
                </div>
            </div>
        </footer>
    </div>
</template>
