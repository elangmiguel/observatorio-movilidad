<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('You are now inspired. :)');


use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;

Schedule::call(fn () => DB::select('select malla_vial.fn_refrescar_vistas()'))
    ->name('refrescar-vistas')
    ->everyFiveMinutes()
    ->withoutOverlapping();
