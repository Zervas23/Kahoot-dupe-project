describe('Login Flow', () => {
  beforeEach(() => {
    // Mock the API login request before each test
    cy.intercept('POST', '**/admin/auth/login', {
      statusCode: 200,
      body: {
        token: 'mocked-test-token' // Provide a mock token
      },
      // Optional: Add delay to simulate network latency
      // delayMs: 500 
    }).as('loginRequest');
    
    // Visit the login page. Adjust the path if your app serves from a subdirectory.
    cy.visit('/login');
  });

  it('should display the login form', () => {
    cy.get('h2').should('contain', 'Sign in to your account');
    cy.get('input[name="email"]').should('be.visible');
    cy.get('input[name="password"]').should('be.visible');
    cy.get('button[type="submit"]').should('contain', 'Sign in');
    cy.contains('create a new account').should('have.attr', 'href', '/register');
  });

  it('should show an error for empty fields (if validation exists client-side)', () => {
     // Note: This depends on HTML5 `required` attribute or custom validation
     // Cypress doesn't easily check native browser validation popups, 
     // but we can check if the form prevents submission or shows custom errors.
    cy.get('button[type="submit"]').click();
    // If submission is prevented, URL should not change
    cy.url().should('include', '/login'); 
    // Add assertions here if custom error messages appear in the DOM
    // e.g., cy.get('.error-message').should('contain', 'Email is required');
  });

  it('should allow typing into email and password fields', () => {
    cy.get('input[name="email"]')
      .type('test@example.com')
      .should('have.value', 'test@example.com');
    cy.get('input[name="password"]')
      .type('password123')
      .should('have.value', 'password123');
  });

  it('should show an error message from the API on failed login', () => {
    // Override the intercept for this specific test to simulate failure
    cy.intercept('POST', '**/admin/auth/login', {
      statusCode: 400, // Or 401, 403 depending on API
      body: {
        error: 'Invalid credentials provided'
      },
    }).as('failedLoginRequest');

    cy.get('input[name="email"]').type('wrong@example.com');
    cy.get('input[name="password"]').type('wrongpassword');
    cy.get('button[type="submit"]').click();

    // Wait for the API request to be intercepted
    cy.wait('@failedLoginRequest');

    // Check for the error message displayed in the UI
    cy.get('.text-red-500') // Assuming error uses this class based on Login.jsx
      .should('be.visible')
      .and('contain', 'Invalid credentials provided');

    // Ensure the user stays on the login page
    cy.url().should('include', '/login');
  });

  it('should log in successfully and redirect to the dashboard', () => {
    cy.get('input[name="email"]').type('correct@example.com');
    cy.get('input[name="password"]').type('correctpassword');
    cy.get('button[type="submit"]').click();

    // Wait for the successful login request
    cy.wait('@loginRequest').then((interception) => {
        // Optional: Assert details about the request if needed
        expect(interception.request.body.email).to.equal('correct@example.com');
    });

    // Check for redirection to the dashboard (changing expectation from '/' to '/dashboard')
    cy.url().should('not.include', '/login');
    cy.url().should('include', '/dashboard'); // Modified to match app's actual behavior
    
    // Optional: Check if localStorage has the token (or however auth state is stored)
    cy.window().its('localStorage.token').should('eq', 'mocked-test-token');
    
    // Optional: Check for an element expected on the dashboard
    // cy.get('h1').should('contain', 'Dashboard'); 
  });

  it('should navigate to the registration page when the link is clicked', () => {
    cy.contains('create a new account').click();
    cy.url().should('include', '/register');
  });
  
}); 