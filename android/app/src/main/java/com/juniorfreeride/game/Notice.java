package com.juniorfreeride.game;

import android.annotation.SuppressLint;
import android.content.Context;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Sayfa hiç açılamadığında görünen ekran: oyunun tabela renklerinde başlık, açıklama ve iki düğme. */
@SuppressLint("ViewConstructor")
final class Notice extends LinearLayout {
    Notice(Context context, int title, int text, Runnable retry, Runnable update) {
        super(context);
        setOrientation(VERTICAL);
        setGravity(Gravity.CENTER);
        setBackgroundColor(color(R.color.emaye));
        setPadding(dp(32), dp(16), dp(32), dp(16));
        addView(label(title, 28, R.color.gunes, Typeface.BOLD), wrap(0, 12));
        addView(label(text, 18, R.color.kirec, Typeface.NORMAL), wrap(0, 22));
        LinearLayout row = new LinearLayout(context);
        row.setGravity(Gravity.CENTER);
        row.addView(button(R.string.retry, retry), wrap(8, 0));
        row.addView(button(R.string.update, update), wrap(8, 0));
        addView(row, wrap(0, 0));
    }

    private int color(int id) { return getResources().getColor(id, null); }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private LayoutParams wrap(int side, int bottom) {
        LayoutParams p = new LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT);
        p.setMargins(dp(side), 0, dp(side), dp(bottom));
        return p;
    }

    private TextView label(int text, int sp, int color, int style) {
        TextView v = new TextView(getContext());
        v.setText(text);
        v.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
        v.setTextColor(color(color));
        v.setTypeface(Typeface.create("sans-serif-condensed", style));
        v.setGravity(Gravity.CENTER);
        v.setMaxWidth(dp(560));
        return v;
    }

    private Button button(int text, final Runnable run) {
        GradientDrawable plate = new GradientDrawable();
        plate.setColor(color(R.color.gunes));
        plate.setCornerRadius(dp(6));
        Button v = new Button(getContext());
        v.setText(text);
        v.setAllCaps(false);
        v.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        v.setTextColor(color(R.color.gece));
        v.setTypeface(Typeface.create("sans-serif-condensed", Typeface.BOLD));
        v.setBackground(plate);
        v.setMinHeight(dp(52));
        v.setPadding(dp(22), 0, dp(22), 0);
        v.setOnClickListener(new OnClickListener() {
            @Override public void onClick(View b) { run.run(); }
        });
        return v;
    }
}
