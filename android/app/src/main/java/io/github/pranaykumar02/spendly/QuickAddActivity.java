package io.github.pranaykumar02.spendly;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.GridLayout;
import android.widget.TextView;
import android.widget.Toast;
import java.math.BigDecimal;
import java.math.RoundingMode;
import org.json.JSONArray;
import org.json.JSONObject;

/** A small window over the home screen to write down an expense. It shows nothing of the account. */
public class QuickAddActivity extends Activity {

    private static final BigDecimal LARGEST = new BigDecimal("100000000000"); // as in the app

    private String user;
    private String category;
    private EditText amount;
    private EditText note;

    /** A word in the language of the app, which hands them over with the amounts. */
    private static String text(JSONObject data, String name) {
        JSONObject texts = data.optJSONObject("texts");
        return texts == null ? "" : texts.optString(name);
    }

    /** What was typed, as an amount with paise. Null when it is none. */
    static BigDecimal read(String typed) {
        String clean = typed.replaceAll("[\u20B9,\\s]", "");
        if (!clean.matches("\\d{1,13}(\\.\\d*)?|\\.\\d+")) return null;
        BigDecimal value = new BigDecimal(clean.endsWith(".") ? clean + "0" : clean).setScale(2, RoundingMode.HALF_UP);
        return value.signum() <= 0 || value.compareTo(LARGEST) > 0 ? null : value;
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        JSONObject data = WidgetBox.data(this);
        if (data == null) { // signed out in the meantime
            startActivity(new Intent(this, MainActivity.class));
            finish();
            return;
        }
        user = data.optString("user");
        setContentView(R.layout.quick_add);
        String title = text(data, "add");
        setTitle(title);
        View root = findViewById(R.id.quick_root);
        root.setLayoutDirection(data.optBoolean("rtl") ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);
        ((TextView) findViewById(R.id.quick_title)).setText(title);
        amount = findViewById(R.id.quick_amount);
        note = findViewById(R.id.quick_note);
        amount.setContentDescription(text(data, "amount"));
        note.setHint(text(data, "note"));
        showCategories(data.optJSONArray("kinds"), saved == null ? null : saved.getString("category"));
        Button save = findViewById(R.id.quick_save);
        save.setText(text(data, "save"));
        save.setOnClickListener((view) -> store(data));
        Button cancel = findViewById(R.id.quick_cancel);
        cancel.setText(text(data, "cancel"));
        cancel.setOnClickListener((view) -> finish());
        amount.requestFocus();
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putString("category", category);
    }

    private void showCategories(JSONArray kinds, String chosen) {
        GridLayout grid = findViewById(R.id.quick_kinds);
        for (int i = 0; kinds != null && i < kinds.length(); i++) {
            JSONObject kind = kinds.optJSONObject(i);
            if (kind == null) continue;
            String name = kind.optString("name");
            TextView chip = (TextView) getLayoutInflater().inflate(R.layout.quick_kind, grid, false);
            chip.setText(kind.optString("icon") + " " + kind.optString("label"));
            GridLayout.LayoutParams place = (GridLayout.LayoutParams) chip.getLayoutParams();
            place.width = 0;
            place.columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f);
            chip.setLayoutParams(place);
            chip.setOnClickListener((view) -> {
                category = name;
                for (int j = 0; j < grid.getChildCount(); j++) grid.getChildAt(j).setSelected(grid.getChildAt(j) == view);
            });
            grid.addView(chip);
            if (category == null || name.equals(chosen)) chip.performClick();
        }
        if (category == null) category = "Other";
    }

    private void store(JSONObject data) {
        BigDecimal value = read(amount.getText().toString());
        if (value == null) {
            amount.setError(text(data, "wrong"));
            amount.requestFocus();
            return;
        }
        boolean stored = WidgetBox.add(this, user, value, category, note.getText().toString().trim());
        Toast.makeText(this, text(data, stored ? "saved" : "full"), Toast.LENGTH_LONG).show();
        if (!stored) return;
        SpendlyWidget.refresh(this);
        finish();
    }
}
