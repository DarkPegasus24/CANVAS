package com.example.canvas.controller;

import com.example.canvas.model.Inspo;
import com.example.canvas.model.dto.InspoRequest;
import com.example.canvas.service.InspoService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/inspos")
@RequiredArgsConstructor
public class InspoController {

    private final InspoService service;

    @GetMapping
    public ResponseEntity<List<Inspo>> getAll(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String search) {
        return ResponseEntity.ok(service.getAll(category, search));
    }

    @GetMapping("/{id}")
    public ResponseEntity<Inspo> getById(@PathVariable String id) {
        return ResponseEntity.ok(service.getById(id));
    }

    @PostMapping
    public ResponseEntity<Inspo> create(@Valid @RequestBody InspoRequest request) {
        Inspo created = service.create(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/{id}")
    public ResponseEntity<Inspo> update(@PathVariable String id, @RequestBody InspoRequest request) {
        return ResponseEntity.ok(service.update(id, request));
    }

    @PatchMapping("/{id}/pin")
    public ResponseEntity<Inspo> togglePin(@PathVariable String id) {
        return ResponseEntity.ok(service.togglePin(id));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        service.delete(id);
        return ResponseEntity.noContent().build();
    }
}
