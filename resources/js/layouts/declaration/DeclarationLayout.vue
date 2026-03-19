<script setup lang="ts">
import { Head, Link } from '@inertiajs/vue3';
import { computed } from 'vue';
import ProgressBar from '@/components/declaration/ProgressBar.vue';
import StepNavigation from '@/components/declaration/StepNavigation.vue';
import { home } from '@/routes';

interface Props {
    title?: string;
    currentStep: number;
    totalSteps?: number;
    canGoBack?: boolean;
    canContinue?: boolean;
    showNavigation?: boolean;
    backRoute?: string;
    continueRoute?: string;
    continueLabel?: string;
    backLabel?: string;
}

const props = withDefaults(defineProps<Props>(), {
    title: 'Declaration',
    totalSteps: 5,
    canGoBack: true,
    canContinue: true,
    showNavigation: true,
    backRoute: undefined,
    continueRoute: undefined,
    continueLabel: 'Continuer',
    backLabel: 'Retour',
});

const emit = defineEmits<{
    back: [];
    continue: [];
}>();

const stepLabels = [
    'Situation',
    'Masse',
    'Coupe',
    'Facades',
    'Recapitulatif',
];

const pageTitle = computed(() => {
    return `${props.title} - Etape ${props.currentStep}/${props.totalSteps}`;
});
</script>

<template>
    <Head :title="pageTitle" />

    <div class="flex min-h-screen flex-col bg-gray-50 dark:bg-gray-900">
        <!-- Header -->
        <header class="border-b border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800">
            <div class="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
                <div class="flex items-center justify-between">
                    <div class="flex items-center gap-4">
                        <Link
                            :href="home()"
                            class="flex items-center gap-2 text-gray-900 hover:text-gray-600 dark:text-white dark:hover:text-gray-300"
                        >
                            <svg class="h-8 w-8" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                <path d="M3 9L12 2L21 9V20C21 20.5304 20.7893 21.0391 20.4142 21.4142C20.0391 21.7893 19.5304 22 19 22H5C4.46957 22 3.96086 21.7893 3.58579 21.4142C3.21071 21.0391 3 20.5304 3 20V9Z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                                <path d="M9 22V12H15V22" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                            </svg>
                            <span class="text-lg font-semibold">CERFA 13703</span>
                        </Link>
                    </div>

                    <div class="flex-1 px-8">
                        <ProgressBar
                            :current-step="currentStep"
                            :total-steps="totalSteps"
                            :step-labels="stepLabels"
                        />
                    </div>

                    <div class="w-32"></div>
                </div>
            </div>
        </header>

        <!-- Main Content -->
        <main class="flex-1">
            <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
                <slot />
            </div>
        </main>

        <!-- Footer Navigation -->
        <footer
            v-if="showNavigation"
            class="border-t border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-800"
        >
            <div class="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
                <StepNavigation
                    :can-go-back="canGoBack"
                    :can-continue="canContinue"
                    :back-route="backRoute"
                    :continue-route="continueRoute"
                    :continue-label="continueLabel"
                    :back-label="backLabel"
                    @back="emit('back')"
                    @continue="emit('continue')"
                />
            </div>
        </footer>
    </div>
</template>
