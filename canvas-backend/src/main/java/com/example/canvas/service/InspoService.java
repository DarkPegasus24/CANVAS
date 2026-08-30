package com.example.canvas.service;

import com.example.canvas.exception.ResourceNotFoundException;
import com.example.canvas.model.Inspo;
import com.example.canvas.model.dto.InspoRequest;
import com.example.canvas.repository.InspoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
@RequiredArgsConstructor
public class InspoService {

    private final InspoRepository repo;
    private final GroqService groqService;

    public List<Inspo> getAll(String category, String search) {
        if (search != null && !search.trim().isEmpty()) {
            String query = search.trim();
            return repo.findByTitleContainingIgnoreCaseOrNotesContainingIgnoreCaseOrderByPinnedDescCreatedAtDesc(query, query);
        }
        if (category != null && !category.trim().isEmpty() && !category.equalsIgnoreCase("all")) {
            return repo.findByCategoryIgnoreCaseOrderByPinnedDescCreatedAtDesc(category.trim());
        }
        return repo.findAllByOrderByPinnedDescCreatedAtDesc();
    }

    public Inspo getById(String id) {
        return repo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Inspiration not found with id: " + id));
    }

    public Inspo create(InspoRequest request) {
        String category = request.getCategory();
        if (category == null || category.trim().isEmpty()) {
            category = groqService.classifyCategory(request.getTitle() + " " + (request.getNotes() != null ? request.getNotes() : ""));
        } else {
            category = category.trim().toLowerCase();
        }

        Inspo inspo = Inspo.builder()
                .title(request.getTitle().trim())
                .link(request.getLink() != null ? request.getLink().trim() : "")
                .category(category)
                .notes(request.getNotes() != null ? request.getNotes().trim() : "")
                .thumbnailUrl(request.getThumbnailUrl())
                .pinned(Boolean.TRUE.equals(request.getPinned()))
                .build();

        return repo.save(inspo);
    }

    public Inspo update(String id, InspoRequest request) {
        Inspo existing = getById(id);

        if (request.getTitle() != null && !request.getTitle().trim().isEmpty()) {
            existing.setTitle(request.getTitle().trim());
        }
        if (request.getLink() != null) {
            existing.setLink(request.getLink().trim());
        }
        if (request.getCategory() != null && !request.getCategory().trim().isEmpty()) {
            existing.setCategory(request.getCategory().trim().toLowerCase());
        }
        if (request.getNotes() != null) {
            existing.setNotes(request.getNotes().trim());
        }
        if (request.getThumbnailUrl() != null) {
            existing.setThumbnailUrl(request.getThumbnailUrl());
        }
        if (request.getPinned() != null) {
            existing.setPinned(request.getPinned());
        }

        return repo.save(existing);
    }

    public Inspo togglePin(String id) {
        Inspo existing = getById(id);
        existing.setPinned(!existing.isPinned());
        return repo.save(existing);
    }

    public void delete(String id) {
        if (!repo.existsById(id)) {
            throw new ResourceNotFoundException("Inspiration not found with id: " + id);
        }
        repo.deleteById(id);
    }

    public Inspo saveDirect(Inspo inspo) {
        if (inspo.getCategory() == null || inspo.getCategory().trim().isEmpty()) {
            inspo.setCategory("general");
        }
        return repo.save(inspo);
    }
}
