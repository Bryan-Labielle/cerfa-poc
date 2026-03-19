<?php

use Illuminate\Support\Facades\Route;
use Laravel\Fortify\Features;

Route::inertia('/', 'Welcome', [
    'canRegister' => Features::enabled(Features::registration()),
])->name('home');

Route::inertia('/plan-masse', 'PlanMasse')->name('plan-masse');

// Declaration workflow routes
Route::prefix('declaration')->name('declaration.')->group(function () {
    Route::inertia('/', 'declaration/Index')->name('index');
    Route::inertia('/situation', 'declaration/Situation')->name('situation');
    Route::inertia('/masse', 'declaration/Masse')->name('masse');
    Route::inertia('/coupe', 'declaration/Coupe')->name('coupe');
    Route::inertia('/facades', 'declaration/Facades')->name('facades');
    Route::inertia('/recapitulatif', 'declaration/Recapitulatif')->name('recap');
});

Route::middleware(['auth', 'verified'])->group(function () {
    Route::inertia('dashboard', 'Dashboard')->name('dashboard');
});

require __DIR__.'/settings.php';
