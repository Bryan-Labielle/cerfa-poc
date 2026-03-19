<script setup lang="ts">
import { Link } from '@inertiajs/vue3';
import { Button } from '@/components/ui/button';

interface Props {
    canGoBack?: boolean;
    canContinue?: boolean;
    backRoute?: string;
    continueRoute?: string;
    continueLabel?: string;
    backLabel?: string;
    isLoading?: boolean;
}

withDefaults(defineProps<Props>(), {
    canGoBack: true,
    canContinue: true,
    backRoute: undefined,
    continueRoute: undefined,
    continueLabel: 'Continuer',
    backLabel: 'Retour',
    isLoading: false,
});

const emit = defineEmits<{
    back: [];
    continue: [];
}>();
</script>

<template>
    <div class="flex items-center justify-between">
        <div>
            <template v-if="backRoute">
                <Link :href="backRoute">
                    <Button
                        variant="outline"
                        :disabled="!canGoBack"
                        class="gap-2"
                    >
                        <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                        </svg>
                        {{ backLabel }}
                    </Button>
                </Link>
            </template>
            <template v-else>
                <Button
                    variant="outline"
                    :disabled="!canGoBack"
                    class="gap-2"
                    @click="emit('back')"
                >
                    <svg class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" />
                    </svg>
                    {{ backLabel }}
                </Button>
            </template>
        </div>

        <div>
            <template v-if="continueRoute">
                <Link :href="continueRoute">
                    <Button
                        :disabled="!canContinue || isLoading"
                        class="gap-2"
                    >
                        <svg
                            v-if="isLoading"
                            class="h-4 w-4 animate-spin"
                            fill="none"
                            viewBox="0 0 24 24"
                        >
                            <circle
                                class="opacity-25"
                                cx="12"
                                cy="12"
                                r="10"
                                stroke="currentColor"
                                stroke-width="4"
                            />
                            <path
                                class="opacity-75"
                                fill="currentColor"
                                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                            />
                        </svg>
                        {{ continueLabel }}
                        <svg v-if="!isLoading" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                        </svg>
                    </Button>
                </Link>
            </template>
            <template v-else>
                <Button
                    :disabled="!canContinue || isLoading"
                    class="gap-2"
                    @click="emit('continue')"
                >
                    <svg
                        v-if="isLoading"
                        class="h-4 w-4 animate-spin"
                        fill="none"
                        viewBox="0 0 24 24"
                    >
                        <circle
                            class="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            stroke-width="4"
                        />
                        <path
                            class="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                        />
                    </svg>
                    {{ continueLabel }}
                    <svg v-if="!isLoading" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" />
                    </svg>
                </Button>
            </template>
        </div>
    </div>
</template>
